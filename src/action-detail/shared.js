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
 * Shaping steps shared by more than one action handler.
 *
 * ORDER, SWAP and DISPENSER all publish a live `state` block derived from rows
 * written AFTER the action confirmed, and all three read their list edits the
 * same way, so both steps live here instead of being duplicated per family.
 ********************************************************************/

'use strict';

const {
    ACTION_BASELINE,
    ledgerEffectsQuery,
    ledgerEffectsBatchQuery
} = require('../db/action_detail/shared_sql');
const gateRegistry = require('../consensus/gate_registry.js');

const DISPENSER_DELAY_PROTOCOL_TIME_GATE =
    'dispenser_delay_protocol_time_activation.DISPENSER_DELAY_PROTOCOL_TIME_ACTIVATION';

const DISPENSE_ZERO_FILL_STATUS = 'invalid: insufficient funds ';
const DISPENSE_ZERO_FILL_REASON = 'The payment was too small to buy one fill at the dispenser\'s price; the coin was kept.';

// Keep the consensus status byte-for-byte intact while giving API clients the
// specific reason for the one DISPENSE rejection that the status cannot express.
function actionStatusReason(row) {
    return row && row.action === 'DISPENSE' && row.status === DISPENSE_ZERO_FILL_STATUS
        ? DISPENSE_ZERO_FILL_REASON
        : null;
}

// The stored verdict on an ANCHOR whose version the indexer refused. It read the
// remaining bytes under another layout, so the payload columns are not facts.
function isUndecodedAnchor(status) {
    return status === 'invalid: VERSION (unknown)';
}

function applyActionStatusReason(row) {
    if(row && typeof row === 'object')
        row.status_reason = actionStatusReason(row);
    return row;
}

// Build the offer's live state: what is left to give and get, its expiration,
// its allow/block lists and its newest status.
async function applyOfferState({ db, config, action_index, type }, data) {
    data['state'] = {
        get_remaining:  data['get_amount'],
        give_remaining: data['give_amount'],
        expiration:     data['expiration'],
        allow_list:     data['allow_list'],
        block_list:     data['block_list'],
        status:         data['current_status']
    }
    delete data['current_status'];
    if(type=='DISPENSER'){
       // One shared derivation for both read lanes. What is left in
       // escrow is create + refills - payouts, and this path used to compute
       // it inline from its own edit/dispense queries while the list lane
       // served nothing at all.
       let escrow = await db.getDispenserEscrowBatch(config, [action_index]);
       let entry  = escrow[String(action_index)];
       data.state.give_remaining = (entry) ? entry.escrow_remaining : null;
       delete data.state.get_remaining;
    }
}

// Statuses after which an offer's escrow is gone. 'cancelling' / 'expiring' are
// still in flight, hence a whitelist and never the negation of 'open'. A
// dispenser's 'empty' is terminal too: the indexer closes a dispenser as empty
// once what it holds can no longer pay a whole GIVE_AMOUNT and refunds that
// residue to the owner, so create + refills - payouts can leave dust (0.00000001)
// the dispenser no longer holds.
const TERMINAL_OFFER_STATUSES = Object.freeze(['complete', 'cancelled', 'expired', 'empty', 'max_dispenses_reached']);

// A terminal offer has released its escrow, so nothing remains on offer. Applies
// to ORDER, SWAP and DISPENSER: their own subtractions reach 0 only on a filled or
// drained offer, not on one expired or cancelled unfilled. Call AFTER any fills.
function applyTerminalOfferState(data) {
    let state = data && data.state;
    if(!state || !TERMINAL_OFFER_STATUSES.includes(String(state.status)))
        return;
    if(Object.prototype.hasOwnProperty.call(state, 'give_remaining'))
        state.give_remaining = '0';
    if(Object.prototype.hasOwnProperty.call(state, 'get_remaining'))
        state.get_remaining = '0';
}

// The allow/block list edits and the expiration an ORDER / SWAP / DISPENSER has
// accumulated since it was created. Shared by all three because the rows have
// the same shape; only DISPENSER gates an edit on the activation delay.
async function applyOfferListEdits({ db, config, coinConfigs, type }, data, results) {
    let now = await db.getMaxBlockTime(config);
    let protocolTimes = new Map();
    let delayUsesProtocolTime = false;
    if(type=='DISPENSER'){
        let resolved = null;
        try { resolved = await db.resolveCoinNetwork(config); }
        catch(e){ /* unavailable config keeps the raw-time fallback */ }
        if(resolved){
            let tip = await db.getMaxBlockIndex(config);
            delayUsesProtocolTime = gateRegistry.activeAt(
                DISPENSER_DELAY_PROTOCOL_TIME_GATE,
                resolved.network, resolved.coin, tip, null);
            let indexes = [tip];
            if(delayUsesProtocolTime)
                indexes.push(...results.map((row) => row.block_index));
            protocolTimes = await db.getProtocolTimesForBlocks(config, indexes, resolved.network);
            if(protocolTimes.has(tip)) now = protocolTimes.get(tip);
        }
    }
    for(let row of results){
        let active = true;
        if(type=='DISPENSER'){
            // Escrow is derived by getDispenserEscrowBatch above;
            // this loop only advances the expiration / list state.
            // Determine if the allow/block list edits are active using DISPENSER_LIST_DELAY.
            // Use a bignumber comparison (matching the indexer's bcgt-based consensus check)
            // rather than a JS '>' on mixed Number/bignumber operands.
            // A row with no block_time cannot be aged, and bcadd() would read it as 0
            // (i.e. active since the epoch), so withhold it instead of leaking a list
            // edit the delay has not released yet. The query2 join guarantees a value.
            let delayStart = delayUsesProtocolTime
                ? protocolTimes.get(Number(row.block_index))
                : row.block_time;
            active = db.util.isNull(delayStart)
                ? false
                : db.util.bcgt(now, db.util.bcadd(delayStart, coinConfigs['DISPENSER_LIST_DELAY']));
        }
        if(!db.util.isNull(row.expiration))  data.state.expiration  = row.expiration;
        if(active){
            if(!db.util.isNull(row.allow_list))  data.state.allow_list  = row.allow_list;
            if(!db.util.isNull(row.block_list))  data.state.block_list  = row.block_list;
        }
    }
}

// De-blank guard. A known action whose dedicated branch matched no row
// (a system-synthesized transaction-less / row-less variant such as an
// XCALL v1 result-marker or an ATTEST v2 expire, or a mirror-injected
// XEXEC / CROSS_SETTLE whose domain row was reorg-dropped after the
// action was minted) would otherwise fall through with all-NULL data
// and render a page emptier
// than the UNKNOWN fallback. Populate the baseline action name / block /
// timestamp / source from the actions + blocks tables so every
// addressable action shows at least those. Transaction-less-safe:
// block is joined via actions.block_index (set for every action) and
// transactions is LEFT joined (NULL tx_index yields NULL tx fields, not
// a dropped row) - the same shape COINPAY_EXPIRE / ORDER_MATCH use. The
// ledger effects (credits / debits / escrows) still attach by
// action_index regardless of this branch.
async function deblankBaseline(db, config, action_index, data) {
    let gres = await db.doQuery(config, ACTION_BASELINE, [action_index]);
    return (gres && gres.length) ? Object.assign({}, data, gres[0]) : data;
}

// The ledger effects of an action: what it credited, what it debited, what it
// put in escrow. Identical for every action (they all key on action_index), so
// a handler only chooses whether each one runs, via its `effects` flags. The
// five non-ledger actions (ADDRESS, BROADCAST, XCALL, NODEPROOF, ROLLCALL) skip
// all three.
const EFFECT_TABLES = [
    { key: 'credits', table: 'credits c1', alias: 'c1' },
    { key: 'debits',  table: 'debits d1',  alias: 'd1' },
    { key: 'escrows', table: 'escrows e1', alias: 'e1' }
];

async function attachLedgerEffects(db, config, action_index, data, effects, preloaded, compactStats) {
    let flags = effects || {};
    for(let effect of EFFECT_TABLES){
        if(flags[effect.key] === false) continue;
        // Page-prefetched rows (prefetchLedgerEffects). The prefetch is
        // driven by these same `effects` flags, so an index that reaches here with a
        // preload in hand was always in that table's prefetched set: a missing map
        // entry means the action has no rows, never "not fetched".
        if(preloaded && preloaded[effect.key]){
            let rows = preloaded[effect.key].get(Number(action_index));
            if(rows && rows.length)
                data[effect.key] = rows;
            continue;
        }
        let query = ledgerEffectsQuery(effect);
        const count = Number(compactStats?.counts?.[effect.key]);
        if(Number.isFinite(count) && count > 50)
            query += ' LIMIT 3';
        let results = await db.doQuery(config, query, [action_index]);
        if(results && results.length)
            data[effect.key] = results;
    }
}

// Prefetch the ledger effects for a whole PAGE of actions: one query per effect
// table over the index set, instead of three queries per action (an N+1 the
// concurrent fan-out overlapped but never removed). `indexesByEffect`
// names, per table, only the action_indexes whose handler actually wants that
// table, so a page of non-ledger actions still issues no query for it.
//
// Byte-parity with attachLedgerEffects is structural, not asserted: the SELECT
// list is the single-index one with the grouping key appended and deleted again
// (leaving the address/tick/amount key order untouched), and the ORDER BY is the
// single-index one with action_index in front, so each index's slice comes back
// in exactly the order the per-index query returns.
//
// Returns { credits, debits, escrows }, each a Map of action_index -> rows.
async function prefetchLedgerEffects(db, config, indexesByEffect) {
    let out = {};
    for(let effect of EFFECT_TABLES){
        let idxs = (indexesByEffect && indexesByEffect[effect.key]) || [];
        let map  = new Map();
        out[effect.key] = map;
        if(!idxs.length) continue;
        let query = ledgerEffectsBatchQuery(effect, idxs);
        let results = await db.doQuery(config, query, [...idxs]);
        for(let row of (results || [])){
            let key = Number(row._group_index);
            delete row._group_index;
            if(!map.has(key)) map.set(key, []);
            map.get(key).push(row);
        }
    }
    return out;
}

module.exports = {
    actionStatusReason,
    applyActionStatusReason,
    isUndecodedAnchor,
    applyOfferState,
    applyTerminalOfferState,
    TERMINAL_OFFER_STATUSES,
    applyOfferListEdits,
    deblankBaseline,
    attachLedgerEffects,
    prefetchLedgerEffects
};
