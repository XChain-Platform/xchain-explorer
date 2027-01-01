/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * XChain Explorer - encoder transaction-status read connector
 *
 ********************************************************************/

'use strict';

const { getLogger } = require('../observability');
const { budgetIn, INTERNAL_CLIENT } = require('./egress_budget.js');
const log = getLogger();
const FETCH_TIMEOUT_MS = 2500;
// Leaves most of the encoder's per-address allowance to sends.
const ENCODER_EGRESS_RPM = 20;
const ANSWER_CACHE_MS = 60 * 1000;
const ANSWER_CACHE_MAX = 1000;
const answers = new Map();
const egressBudgets = new Map();

async function readEncoderTxStatus({ base, coin, txid, client }){
    if(!base) return null;
    const now = Date.now();
    const cacheKey = base + '|' + coin + '|' + txid;
    const hit = answers.get(cacheKey);
    if(hit && now - hit.at < ANSWER_CACHE_MS) return hit.value;
    const budget = budgetIn(egressBudgets, base);
    const key = String(client || INTERNAL_CLIENT);
    if(!budget.admits(key, now, ENCODER_EGRESS_RPM)) return null;
    budget.record(key, now);
    // Holding the promise keeps viewers who arrive together to one question.
    const value = askEncoder(base, coin, txid);
    answers.set(cacheKey, { at: now, value });
    while(answers.size > ANSWER_CACHE_MAX) answers.delete(answers.keys().next().value);
    return value;
}

async function askEncoder(base, coin, txid){
    try {
        const url = base.replace(/\/+$/, '') + '/';
        const res = await fetch(url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', method: 'get_tx_status', params: { txid }, id: 1 }),
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)
        });
        if(!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        const status = json && json.result && json.result.status;
        if(['mempool', 'chain', 'unknown'].includes(status)) return status;
        throw new Error('malformed get_tx_status response');
    } catch(e){
        log.warn('ENCODER_TX_STATUS_UNAVAILABLE', {
            method: 'getTxStatus', code: coin, err: e && e.message ? e.message : e
        });
        return null;
    }
}

module.exports = {
    readEncoderTxStatus, FETCH_TIMEOUT_MS, ENCODER_EGRESS_RPM, ANSWER_CACHE_MS
};
