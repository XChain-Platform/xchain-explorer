/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - UTXO tracker read connector
 *
 * The two calls the explorer makes to a coin's xchain-utxo-tracker: GET
 * /info/<address>, the live native balance and UTXO figures an address page
 * and every balances batch entry carry, and POST /history, the native coin
 * history POST /{COIN}/api/native_history passes through.
 *
 * The tracker rate-limits per connecting IP (UTXO_TRACKER_RATE_LIMIT_RPM,
 * default 500 a minute) and this whole process is one IP to it, while a
 * balances batch spends up to twenty reads. Left alone, a few distinct clients
 * each well inside their own explorer limits drain that one bucket and every
 * client's answers lose their tracker figures. So, as the indexer connector
 * does, the explorer keeps its own fair-share budget per tracker below the
 * tracker's ceiling (egress_budget.js): a client over its share is answered
 * "unavailable" locally without a call, and a light client keeps its share.
 * A 429 that still comes back pauses that tracker for its Retry-After, and the
 * unavailable warn line is aggregated per tracker per minute rather than one
 * line per refused read.
 *
 ********************************************************************/

'use strict';

const net = require('net');
const { budgetIn, INTERNAL_CLIENT } = require('./egress_budget.js');
// Resolved at require time: getLogger() reaches the real shipper once api.js
// has installed observability and falls through to bare console.* before that.
const { getLogger } = require('../observability');
const log = getLogger();

// Below the tracker's default 500 a minute, leaving room for the odd read that
// slips between the admission check and the call. EXPLORER_TRACKER_EGRESS_RPM
// overrides it for a tracker run with a different UTXO_TRACKER_RATE_LIMIT_RPM.
const DEFAULT_EGRESS_RPM  = 450;
const FETCH_TIMEOUT_MS    = 6000;
// Pause after an upstream 429: its Retry-After in seconds, clamped to this range.
const COOLDOWN_MIN_MS     = 1000;
const COOLDOWN_MAX_MS     = 60 * 1000;
const WARN_WINDOW_MS      = 60 * 1000;
const TX_BLOCK_CACHE_MS   = 5000;
const TX_BLOCK_TIMEOUT_MS = 2500;
const TX_BLOCK_CACHE_MAX  = 1000;

// Control maps are keyed by configured tracker URL. The response cache also uses
// the txid, so it has its own hard limit below.
const egressBudgets = new Map();   // tracker base -> EgressBudget
const cooldownUntil = new Map();   // tracker base -> epoch ms the 429 pause ends
const warnState     = new Map();   // tracker base -> counts since the last line
const txBlockCache  = new Map();   // tracker base + txid -> short confirmed/miss answer

function egressLimit(env){
    let n = parseInt(env && env.EXPLORER_TRACKER_EGRESS_RPM, 10);
    return n > 0 ? n : DEFAULT_EGRESS_RPM;
}

// Retry-After in the seconds form express-rate-limit sends; anything else takes
// the minimum.
function cooldownMs(retryAfter){
    const s = String(retryAfter == null ? '' : retryAfter).trim();
    if(!/^[0-9]{1,6}$/.test(s)) return COOLDOWN_MIN_MS;
    return Math.min(Math.max(Number(s) * 1000, COOLDOWN_MIN_MS), COOLDOWN_MAX_MS);
}

// Count one unavailable answer and log at most one UTXO_TRACKER_UNAVAILABLE line
// per tracker per window. The first one logs at once; the next line carries the
// counts since the last: `failed` (the tracker was asked and did not answer) and
// `shed` (not asked: over the client's share, or inside a 429 pause). Returns null,
// the reader's "no tracker figures" answer.
function noteUnavailable(base, coin, kind, err, method = 'getAddressTrackerInfo'){
    let s = warnState.get(base);
    if(!s){ s = { lastAt: null, failed: 0, shed: 0 }; warnState.set(base, s); }
    s[kind]++;
    const now = Date.now();
    if(s.lastAt !== null && now - s.lastAt < WARN_WINDOW_MS) return null;
    log.warn('UTXO_TRACKER_UNAVAILABLE', { method, code: coin, err, failed: s.failed, shed: s.shed });
    Object.assign(s, { lastAt: now, failed: 0, shed: 0 });
    return null;
}

function cachedTxBlock(base, txid, now){
    const key = base + '|' + txid;
    const hit = txBlockCache.get(key);
    if(!hit || now - hit.at >= TX_BLOCK_CACHE_MS){
        if(hit) txBlockCache.delete(key);
        return { key, hit: false, value: null };
    }
    txBlockCache.delete(key);
    txBlockCache.set(key, hit);
    return { key, hit: true, value: hit.value };
}

function rememberTxBlock(key, value, now){
    txBlockCache.set(key, { at: now, value });
    while(txBlockCache.size > TX_BLOCK_CACHE_MAX)
        txBlockCache.delete(txBlockCache.keys().next().value);
}

function trackerRpcUrl(base){ return base.replace(/\/+$/, '') + '/'; }

async function fetchTxBlock(base, txid){
    const res = await fetch(trackerRpcUrl(base), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'get_tx_block', params: { txid }, id: 1 }),
        signal: AbortSignal.timeout(TX_BLOCK_TIMEOUT_MS)
    });
    if(res.status === 429)
        cooldownUntil.set(base, Date.now() + cooldownMs(res.headers && res.headers.get('retry-after')));
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    if(json && Object.prototype.hasOwnProperty.call(json, 'result')) return json.result;
    throw new Error('malformed get_tx_block response');
}

// The tracker's block with its height as a plain whole number. The tracker sends an
// unsigned JSON number; any other form is refused, as an answer without a height is.
function checkedTxBlock(block){
    if(block === null) return null;
    const height = block && block.block_height;
    if(!Number.isSafeInteger(height) || height < 0) throw new Error('malformed get_tx_block result');
    // Adding 0 turns -0 into 0.
    return { ...block, block_height: height + 0 };
}

// One exact tracker question, sharing the address/history fair-share budget and
// timeout. `available` distinguishes a real null answer from a shed or failed read.
async function readTrackerTxBlock({ base, txid, client, coin, env }){
    const now = Date.now();
    const cached = cachedTxBlock(base, txid, now);
    if(cached.hit) return { available: true, block: cached.value };
    if(now < (cooldownUntil.get(base) || 0)){
        noteUnavailable(base, coin, 'shed', 'HTTP 429 (paused for Retry-After)', 'getTxBlock');
        return { available: false, block: null };
    }
    const key = String(client || INTERNAL_CLIENT);
    const budget = budgetIn(egressBudgets, base);
    if(!budget.admits(key, now, egressLimit(env))){
        noteUnavailable(base, coin, 'shed', 'tracker egress budget (client over its fair share)', 'getTxBlock');
        return { available: false, block: null };
    }
    budget.record(key, now);
    try {
        const block = checkedTxBlock(await fetchTxBlock(base, txid));
        rememberTxBlock(cached.key, block, now);
        return { available: true, block };
    } catch(e){
        noteUnavailable(base, coin, 'failed', e && e.message ? e.message : e, 'getTxBlock');
        return { available: false, block: null };
    }
}

async function fetchInfo(base, address){
    const url = base.replace(/\/+$/, '') + '/info/' + encodeURIComponent(address);
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if(res.status === 429)
        cooldownUntil.set(base, Date.now() + cooldownMs(res.headers && res.headers.get('retry-after')));
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    if(j && j.balances && j.utxos) return j;
    throw new Error('malformed /info response');
}

// The tracker's /info answer for `address`, or null when it is unavailable to this
// caller right now. `client` is the end client the read is made for (its IP), or
// absent for a read no client caused; `env` is the caller's live env view.
async function readTrackerInfo({ base, address, client, coin, env }){
    const now = Date.now();
    if(now < (cooldownUntil.get(base) || 0))
        return noteUnavailable(base, coin, 'shed', 'HTTP 429 (paused for Retry-After)');
    const key    = String(client || INTERNAL_CLIENT);
    const budget = budgetIn(egressBudgets, base);
    if(!budget.admits(key, now, egressLimit(env)))
        return noteUnavailable(base, coin, 'shed', 'tracker egress budget (client over its fair share)');
    budget.record(key, now);
    try {
        return await fetchInfo(base, address);
    } catch(e){
        return noteUnavailable(base, coin, 'failed', e && e.message ? e.message : e);
    }
}

// A history page reads many addresses' confirmed transactions, so it gets more
// time than a single /info read before the explorer gives up on it.
const HISTORY_TIMEOUT_MS = 15000;

// The tracker's own answer headers a history caller pages and judges freshness by.
const HISTORY_HEADERS = ['x-next-cursor', 'x-tracker-height', 'x-node-height', 'x-sync-lag', 'x-synced',
    'x-reorg-count', 'x-tracker-tip-hash', 'x-mempool-ready', 'retry-after'];

// The end client as one X-Forwarded-For value: the explorer's own trust-proxy
// resolution of it, never a header the client sent, with an IPv4-mapped IPv6
// address written as plain IPv4 so the tracker keys one client one way.
function forwardedFor(client){
    const ip = String(client || '').replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
    return net.isIP(ip) ? ip : null;
}

/**
 * POST `body` to the tracker's /history, charged to `client` against the same
 * fair-share budget and 429 pause as /info. Exactly one upstream call, or none:
 * { status, json, headers } for any answer the tracker gave (its refusals
 * included), or { unavailable, retryAfter } when it was not asked or did not answer.
 */
async function postTrackerHistory({ base, body, client, coin, env }){
    const now = Date.now();
    const pausedUntil = cooldownUntil.get(base) || 0;
    if(now < pausedUntil)
        return { unavailable: 'shed', retryAfter: Math.ceil((pausedUntil - now) / 1000) };
    const key    = String(client || INTERNAL_CLIENT);
    const budget = budgetIn(egressBudgets, base);
    if(!budget.admits(key, now, egressLimit(env))){
        noteUnavailable(base, coin, 'shed', 'tracker egress budget (client over its fair share)');
        return { unavailable: 'shed', retryAfter: 60 };
    }
    budget.record(key, now);
    try {
        const headers = { 'Content-Type': 'application/json' };
        // The tracker's per-IP watch budget needs the wallet, not this process.
        const forwarded = forwardedFor(client);
        if(forwarded) headers['X-Forwarded-For'] = forwarded;
        const res = await fetch(base.replace(/\/+$/, '') + '/history', {
            method: 'POST', headers, body: JSON.stringify(body),
            signal: AbortSignal.timeout(HISTORY_TIMEOUT_MS)
        });
        if(res.status === 429)
            cooldownUntil.set(base, Date.now() + cooldownMs(res.headers && res.headers.get('retry-after')));
        const answerHeaders = {};
        for(const name of HISTORY_HEADERS){
            const value = res.headers && res.headers.get(name);
            if(value !== null && value !== undefined) answerHeaders[name] = value;
        }
        let json = null;
        try { json = await res.json(); } catch(_){ json = null; }
        if(json === null || typeof json !== 'object') throw new Error('HTTP ' + res.status + ' with no JSON body');
        return { status: res.status, json, headers: answerHeaders };
    } catch(e){
        noteUnavailable(base, coin, 'failed', e && e.message ? e.message : e);
        return { unavailable: 'failed', retryAfter: null };
    }
}

module.exports = { readTrackerInfo, readTrackerTxBlock, postTrackerHistory };
