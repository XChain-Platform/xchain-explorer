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
 * Detail handlers for the token-supply and transfer actions: AIRDROP, DESTROY,
 * DIVIDEND, ISSUE, LINK, LIST_SHARE, MINT, SEND, SWEEP and XPOLICY.
 ********************************************************************/

'use strict';

// Statement text lives under src/db/ with the rest of the explorer's SQL.
const sql = require('../db/action_detail/tokens_sql.js');
const bridgeSql = require('../db/action_detail/xbridge_sql.js');
const { tablesPresent, setTablesAbsent, isMissingTableError,
        columnsPresent, setColumnsAbsent, isUnknownColumnError } = require('../db/schema_probe.js');

// Declare which user-encodable wire formats this handler's page renders, and why any
// other format is left unrendered. Non-enumerable, so the declaration is not mistaken
// for a getActionData hook by anything walking a handler's keys.
function declareFormats(handler, renderedFormats, unrenderedFormats) {
    Object.defineProperties(handler, {
        renderedFormats:   { value: Object.freeze(renderedFormats) },
        unrenderedFormats: { value: Object.freeze(unrenderedFormats) },
    });
}

// Read every leg of a multi-leg SEND or DESTROY, in wire order when the connected
// replica records leg_ordinal. A replica without it takes the unsorted read, which
// is exactly what every replica got before the column existed.
async function readLegs(ctx, table, legsQuery){
    const { db, config, action_index, compact, compactStats } = ctx;
    const columns = [sql.LEG_ORDINAL_COLUMN];
    const ordered = await columnsPresent(db, config, table, columns);
    const count = Number(compactStats?.counts?.[table]);
    const bounded = compact && Number.isFinite(count) && count > 50;
    const statement = hasOrdinal => `${legsQuery(hasOrdinal)}${bounded ? ' LIMIT 3' : ''}`;
    try {
        return await db.doQuery(config, statement(ordered), [action_index]);
    } catch(e) {
        // The net under a probe that answered wrong: record the real shape, read unsorted.
        if(!ordered || !isUnknownColumnError(e)) throw e;
        setColumnsAbsent(db, config, table, columns);
        return db.doQuery(config, statement(false), [action_index]);
    }
}

const AIRDROP = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.AIRDROP_QUERY;
        query2 = sql.AIRDROP_QUERY2;
        return { query, query2, query3 };
    },
    afterQuery2(ctx, data, results) {
        data.airdrops = results;
    },
};

const DESTROY = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.DESTROY_QUERY;
        return { query, query2, query3 };
    },
    // Attach every burn leg; the leg read is probe-guarded, so it runs here rather
    // than in the static query2 slot.
    async afterMain(ctx, data) {
        const legs = await readLegs(ctx, 'destroys', sql.destroyLegsQuery);
        if(legs && legs.length) data.destroys = legs;
    },
};

const DIVIDEND = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.DIVIDEND_QUERY;
        return { query, query2, query3 };
    },
};

const ISSUE = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.ISSUE_QUERY;
        return { query, query2, query3 };
    },
    // Attach the format 7 bridge opt-in fields; every other format reads nothing more.
    async afterMain(ctx, data) {
        if(ctx.db.util.isNull(data['action_format']) || Number(data['action_format']) !== 7) return;
        const row = await readIssueBridge(ctx);
        data.bridge_chains = row ? row.bridge_chains : null;
        data.min_depth     = row ? row.min_depth : null;
        data.lock_bridge   = row ? row.lock_bridge : null;
    },
};

// Read one ISSUE's bridge columns, or null on a replica that predates them.
async function readIssueBridge({ db, config, action_index }){
    const columns = sql.ISSUE_BRIDGE_COLUMNS;
    if(!await columnsPresent(db, config, 'issues', columns)) return null;
    try {
        const rows = await db.doQuery(config, sql.ISSUE_BRIDGE_QUERY, [action_index]);
        return (rows && rows.length) ? rows[0] : null;
    } catch(e) {
        // The net under a probe that answered wrong: record the real shape and show no bridge fields.
        if(!isUnknownColumnError(e)) throw e;
        setColumnsAbsent(db, config, 'issues', columns);
        return null;
    }
}

const LINK = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.LINK_QUERY;
        return { query, query2, query3 };
    },
};

const MINT = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.MINT_QUERY;
        return { query, query2, query3 };
    },
};

const SEND = {
    queries() {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.SEND_QUERY;
        return { query, query2, query3 };
    },
    // Add any SENDS to the send data, so a send to several recipients lists
    // every one of them in the order it was broadcast
    async afterMain(ctx, data) {
        const legs = await readLegs(ctx, 'sends', sql.sendLegsQuery);
        if(legs && legs.length) data.sends = legs;
    },
};

const SWEEP = {
    // A sweep moves an address's holdings to one destination. Balances,
    // ownerships, orders, swaps and dispensers are separate flags, so each
    // kind can be swept on its own.
    queries({ action_index }) {
        let query  = null;
        let query2 = null;
        let query3 = null;
        query = sql.SWEEP_QUERY;
        query2 = sql.SWEEP_QUERY2;
        return { query, query2, query3 };
    },
    // Add any ISSUES to the sweep data: token ownership a sweep hands over is
    // recorded as issue rows under the sweep's own action
    afterQuery2(ctx, data, results) {
        data.issues = results;
    },
};

// XBRIDGE action (the cross-chain bridge leg: v0/v3 lock on BTC, v1/v4 burn off
// BTC, v2/v5 the mirror-injected settle). The baseline row (action, format,
// source, block, tx) comes from getActionData's de-blank fallback and this
// handler attaches the bridge context that is knowable on THIS chain:
//
//   - a user leg's own facts are its `xbridges` row, written at parse time on the
//     chain it was broadcast from: destination chain and address, the decimals and
//     minimum depth stamped at its block, its memo and its verdict. An injected
//     leg writes no such row;
//   - an injected leg is keyed by its OWN action_index in bridge_settlements,
//     the table the settle pass writes, so v2/v5 resolve their transfer_id,
//     kind, the source leg they close and the destination they credited;
//   - a user leg's settlement is applied on the OTHER chain (a BTC lock settles
//     on DOGE, a DOGE burn settles on BTC), so this chain never holds a settlement
//     row for it and `bridge_settlement` stays null. Its state is the hub-mirrored
//     bridge_transfers row keyed by its source ref, read from the co-located hub DB:
//     a finalized or retracted row ends the in-flight state and names the transfer,
//     no row is the in-flight state (`bridge_pending: true`), and a hub DB that
//     cannot be read leaves `bridge_pending` omitted, because nothing was read;
//   - a replica that has not taken the indexer's bridge-tables migration holds
//     neither table, so this node knows NOTHING about the leg. Every key above is
//     then omitted rather than nulled: absence reads as unknown, while
//     `bridge_pending: true` would tell a holder their transfer is in flight on
//     the strength of a table that was never read.
//
// The amount moved is not re-read here: the shared ledger-effect step already
// attaches the credits and debits (the escrow credit on a lock, the escrow debit
// on an out-leg), which is the same ledger the consensus rule wrote.

// The xbridges columns a user leg's detail card reads.
const XBRIDGE_RECORD_KEYS = ['dest_chain', 'dest_address', 'decimals', 'min_depth', 'memo', 'status'];

// Read one bridge table only when the connected schema carries it: on a replica that
// never took the bridge migration the statement is error 1146 for the whole action
// page, and the page is worth more than the section. Answers null when nothing was read.
async function readBridgeTable({ db, config, action_index }, table, statement, args = [action_index]){
    if(!await tablesPresent(db, config, [table])) return null;
    try {
        return await db.doQuery(config, statement, args);
    } catch(e) {
        // The net under a probe that answered wrong (it failed, or the table went
        // away under a live explorer). A failure that is not a missing table is a
        // real query failure and stays the caller's to handle.
        if(!isMissingTableError(e)) throw e;
        setTablesAbsent(db, config, [table]);
        return null;
    }
}

// Lift a user leg's own record to the top level; never overwrite a tick the baseline resolved.
function attachXbridgeRecord(data, rows){
    const row = (rows && rows.length) ? rows[0] : null;
    if(!row) return;
    for(const key of XBRIDGE_RECORD_KEYS)
        data[key] = row[key];
    data['tick'] = data['tick'] || row.tick || null;
}

// Lift the settle row's identifying fields and destination so the card and summary
// read one shape whether the leg was injected or broadcast. Keep record values when present.
function attachXbridgeSettlement(data, settle){
    let row = (settle && settle.length) ? settle[0] : null;
    data['bridge_settlement'] = row;
    data['transfer_id']   = (row) ? row.transfer_id : null;
    data['bridge_kind']   = (row) ? row.kind        : null;
    data['tick']          = (row) ? row.tick        : (data['tick'] || null);
    data['bridge_pending'] = (row) ? false : true;
    if(row){
        for(const key of ['dest_chain', 'dest_address'])
            if(data[key] == null && row[key] != null) data[key] = row[key];
    }
}

// The mirror-injected formats (v2/v5): their source ref names a leg on another chain.
const XBRIDGE_INJECTED_FORMATS = [2, 5];

// Read the transfer a user leg opened from the co-located hub DB, never a replica's
// stale copy. Null when that DB is not configured or lacks the table.
async function readUserLegTransfer({ db, config, action_index }){
    if(typeof db.bridgeTransferSource !== 'function') return null;
    let src;
    // The resolver refuses only a missing or unsafe hub DB entry, which is unknown here.
    try { src = db.bridgeTransferSource(config); } catch(e) { return null; }
    try {
        return await db.doQuery(config, bridgeSql.xbridgeTransferBySrc(src.table),
            [src.chain, action_index, src.network]);
    } catch(e) {
        // Same net as readBridgeTable: only a missing table degrades to unknown.
        if(!isMissingTableError(e)) throw e;
        return null;
    }
}

// Settle a user leg from its mirrored transfer; an unread mirror drops the pending claim.
function attachUserLegTransfer(data, transfers){
    if(transfers === null){
        delete data['bridge_pending'];
        return;
    }
    const row = transfers.length ? transfers[0] : null;
    data['bridge_pending']  = !row;
    // Present even while null: the hub moves it later, so the action LRU must skip it.
    data['bridge_transfer'] = row;
    if(!row) return;
    data['transfer_id']            = row.transfer_id;
    data['bridge_transfer_status'] = row.status;
    data['bridge_effective_time']  = row.effective_time;
}

const XBRIDGE = {
    // No static detail query: both bridge reads are probe-guarded, so they run in
    // afterMain, and the de-blank baseline is the main row.
    queries() {
        return { query: null, query2: null, query3: null };
    },
    async afterMain(ctx, data) {
        attachXbridgeRecord(data, await readBridgeTable(ctx, bridgeSql.XBRIDGES_TABLE, bridgeSql.XBRIDGE_RECORD));
        const settle = await readBridgeTable(ctx, bridgeSql.BRIDGE_SETTLEMENTS_TABLE, bridgeSql.XBRIDGE_SETTLEMENT);
        if(settle === null) return;
        attachXbridgeSettlement(data, settle);
        const injectedFormat = XBRIDGE_INJECTED_FORMATS.includes(Number(data.action_format));
        if(!data['bridge_settlement'] && !injectedFormat)
            attachUserLegTransfer(data, await readUserLegTransfer(ctx));
        // A refused broadcast of a system-injected format moved nothing and never settles.
        if(!data['bridge_settlement'] && injectedFormat && /^invalid/i.test(String(data['status'] || '')))
            data['bridge_pending'] = false;
    },
};

// Read an anchor's signed snapshot from the co-located hub DB, never a replica's copy,
// which sync never fills. Null when that DB is not configured or lacks the table.
async function readHubSnapshot({ db, config }, snapshotTable, snapshotSql, snapshotId){
    if(typeof db.bridgeSnapshotSource !== 'function') return null;
    let src;
    // The resolver refuses only a missing or unsafe hub DB entry, which is unknown here.
    try { src = db.bridgeSnapshotSource(config, snapshotTable); } catch(e) { return null; }
    try {
        return await db.doQuery(config, snapshotSql(src.table), [snapshotId, src.network]);
    } catch(e) {
        // Same net as readBridgeTable: only a missing table degrades to unknown.
        if(!isMissingTableError(e)) throw e;
        return null;
    }
}

function settlementAnchor(snapshotTable, snapshotSql, snapshotKey, attachOutcome){
    return {
        queries() {
            return { query: null, query2: null, query3: null };
        },
        async afterMain(ctx, data) {
            const settle = await readBridgeTable(ctx, bridgeSql.BRIDGE_SETTLEMENTS_TABLE, bridgeSql.XBRIDGE_SETTLEMENT);
            if(settle === null) return;
            const row = settle.length ? settle[0] : null;
            data['bridge_settlement'] = row;
            data['snapshot_id'] = row ? row.transfer_id : null;
            if(attachOutcome) attachOutcome(data, row);
            if(!row) return;
            const snap = await readHubSnapshot(ctx, snapshotTable, snapshotSql, row.transfer_id);
            if(snap !== null) data[snapshotKey] = snap.length ? snap[0] : null;
        },
    };
}

function attachPolicyOutcome(data, row){
    data['bridge_kind'] = row ? row.kind : null;
    data['snapshot_outcome'] = !row ? null : row.kind === 'policy' ? 'applied' : row.kind;
    if(row && row.kind === 'refused')
        data['status'] = 'refused: policy snapshot not applied';
}

const XPOLICY = settlementAnchor(bridgeSql.POLICY_SNAPSHOTS_TABLE, bridgeSql.policySnapshotSql,
    'policy_snapshot', attachPolicyOutcome);
const LIST_SHARE = settlementAnchor(bridgeSql.LIST_SNAPSHOTS_TABLE, bridgeSql.listSnapshotSql, 'list_snapshot');

// AIRDROP, DESTROY and SEND show every leg in one table whatever format encoded it,
// and each leg row carries the memo the later formats add. ISSUE switches on
// action_format in the client: v1-v5 each reveal their own field group, v6 the
// controller card and v7 the bridge card fed by the afterMain read above. XBRIDGE
// labels every user leg (v0/v1 coin, v3/v4 token) by its version.
declareFormats(AIRDROP,  [0, 1, 2, 3], {});
declareFormats(DESTROY,  [0, 1, 2], {});
declareFormats(DIVIDEND, [0], {});
declareFormats(ISSUE,    [0, 1, 2, 3, 4, 5, 6, 7], {});
declareFormats(LINK,     [0], {});
declareFormats(MINT,     [0], {});
declareFormats(SEND,     [0, 1, 2, 3], {});
declareFormats(SWEEP,    [0], {});
declareFormats(XBRIDGE,  [0, 1, 3, 4], {});

module.exports = {
    AIRDROP,
    DESTROY,
    DIVIDEND,
    ISSUE,
    LINK,
    LIST_SHARE,
    MINT,
    SEND,
    SWEEP,
    XBRIDGE,
    XPOLICY
};
