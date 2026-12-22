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
 * XChain Explorer - API keyset paging (?before= / ?after=)
 *
 * One part of src/db/query_sql.js: an API list page addressed by its cursor
 * column instead of by ?page=. A deep OFFSET reads every skipped index entry
 * before the page, so page 101 costs a hundred pages; a bound on the cursor
 * reads one page from the index whatever its depth. The bound is the same
 * ` AND <cursor> < ?` predicate the explorer transport's next/prev paging
 * carries in sql.where.offset, so every listed reader already places and binds
 * it; getHistory builds its own WHERE and reads sql.keyset instead.
 *
 * Lists with a unique scalar cursor use one bound value. Lists whose first
 * order component has ties use a composite cursor containing every ORDER BY
 * component, so a page edge cannot skip the remaining rows in a tie.
 *
 * Plain functions, not a class body: they take the Database as `db` and
 * nothing here reaches Database.prototype.
 *
 ********************************************************************/

'use strict';

const { cursorField } = require('./offset_cursors.js');
const { DbInputError } = require('../shared.js');

// Lists whose driving table has a stable total order. Most use the reader's
// scalar cursor column. The few fan-out lists declare every ORDER BY component
// below so a bound cannot split a tie and skip the remaining rows.
const KEYSET_METHODS = new Set([
    'getHistory', 'getCommitments', 'getActions', 'getBlocks', 'getPriceSnapshots',
    'getAddresses', 'getAirdrops', 'getAnchors', 'getAttestations', 'getBatches',
    'getBetFeeds', 'getBets', 'getBroadcasts', 'getCallbacks', 'getCapabilitySnapshots',
    'getCapabilitySlashEvents', 'getCheckpoints', 'getCollectibles', 'getCollects',
    'getCoinpayExpires', 'getCoinpayObligations', 'getCoinpays', 'getContracts',
    'getContractDelegations', 'getContractStakes', 'getContractUnstakes', 'getControllers',
    'getCrossChainMatches', 'getCrossChainSettlements',
    'getDelegations', 'getDeposits', 'getDeployChunks', 'getDestroys',
    'getDispenserCancels', 'getDispenserCloses', 'getDispenserEdits',
    'getDispenserExpires', 'getDispensers', 'getDispenses', 'getDividends',
    'getEmissions', 'getExecutions', 'getFees', 'getFiles',
    'getFullNodeVerifications', 'getGovernanceProposals', 'getGovernanceVotes',
    'getHolders', 'getIssues', 'getLinks', 'getLists', 'getMarketHistory', 'getMarketOrders',
    'getMarkets', 'getMessages', 'getMints',
    'getOraclePrices', 'getOrderCancels', 'getOrderEdits', 'getOrderExpires',
    'getOrderMatches', 'getOrders', 'getPeers', 'getPolls', 'getPrices', 'getReorgs',
    'getSends', 'getSlashEvents', 'getSlashProposals', 'getSleeps', 'getStakeKeyRevocations',
    'getStakes', 'getSwapCancels', 'getSwapEdits', 'getSwapExpires', 'getSwapMatches',
    'getSwaps', 'getSweeps', 'getTelemetryPings', 'getUnstakes',
    'getValidatorCapabilities', 'getValidatorRewards', 'getValidators', 'getVoteDelegations',
    'getWithdrawals', 'getXcalls', 'getAttestValidatorStats',
    'getAnchorRewardAttestations', 'getConsensusState', 'getConfigs'
]);

const COMPOSITE_KEYSETS = Object.freeze({
    getAnchors: [
        { sql: 'm.action_index', row: 'action_index', type: 'integer' },
        { sql: 'm.section_index', row: 'section_index', type: 'integer', direction: 'ASC' },
    ],
    getHolders: [
        { sql: 'm.amount_num', row: 'amount', type: 'decimal' },
        { sql: 'm.address_id', row: 'cursor_address_id', type: 'integer' },
        { sql: 'm.id', row: 'cursor_balance_id', type: 'integer' },
    ],
});

function keysetParts(method){
    return COMPOSITE_KEYSETS[method] || [{
        sql: cursorField(method), row: cursorField(method).replace(/^\w+\./, ''), type: 'integer'
    }];
}

// The row field a page's next cursor is read from: the cursor column without its alias.
function keysetColumn(method){
    let parts = keysetParts(method);
    return parts.length == 1 ? parts[0].row : parts.map(part => part.row);
}

function decodeCursor(db, method, raw){
    let parts = keysetParts(method);
    let values = parts.length == 1 ? [raw] : (() => {
        try { return JSON.parse(raw); } catch(e) { return null; }
    })();
    if(!Array.isArray(values) || values.length != parts.length)
        return null;
    for(let idx = 0; idx < parts.length; idx++){
        let value = values[idx];
        if(parts[idx].type == 'integer'){
            if(!db.util.isSafeIntegerParam(value)) return null;
            values[idx] = Number(value);
        } else if(parts[idx].type == 'decimal') {
            if(typeof value != 'string' || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return null;
        } else if(typeof value != 'string' || value.length > 250) {
            return null;
        }
    }
    return values;
}

function opposite(value, left, right){
    return value == left ? right : left;
}

function componentOps(parts, op, order){
    let firstOrder = parts[0].direction || order;
    return parts.map(part => (part.direction || order) == firstOrder ? op : opposite(op, '<', '>'));
}

function boundSql(parts, ops){
    return parts.map((part, idx) => {
        let equal = parts.slice(0, idx).map(prefix => prefix.sql + ' = ?');
        return '(' + [...equal, part.sql + ' ' + ops[idx] + ' ?'].join(' AND ') + ')';
    }).join(' OR ');
}

function boundArgs(values){
    return values.flatMap((value, idx) => [...values.slice(0, idx), value]);
}

// The one keyset bound a request carries, or null. Refused with a 400 when the
// scalar or composite value is invalid, when both bounds are given, or when the
// list has no keyset paging.
function requestedKeyset(db, method, q){
    let given = ['before', 'after'].filter((name) => q && q[name] !== undefined);
    if(!given.length)
        return null;
    if(given.length > 1)
        throw new DbInputError('Use before or after, not both', 'INVALID_CURSOR');
    let name = given[0];
    if(!KEYSET_METHODS.has(method))
        throw new DbInputError('This list does not page by ' + name, 'CURSOR_UNSUPPORTED');
    let values = decodeCursor(db, method, q[name]);
    if(!values)
        throw new DbInputError('Invalid ' + name + ' cursor', 'INVALID_CURSOR');
    return {
        op: (name == 'before') ? '<' : '>',
        values,
        ...(values.length == 1 ? { value: values[0] } : {}),
    };
}

// Turn ?before=/?after= into the cursor predicate and drop the page's OFFSET, so
// page is ignored. Runs after apiPageOffset; the explorer transport never calls it.
function apiKeyset(db, config, q, order){
    let sql    = config.data.sql;
    let method = config.data.method;
    let keyset = requestedKeyset(db, method, q);
    if(KEYSET_METHODS.has(method))
        sql.keysetColumn = keysetColumn(method);
    if(!keyset)
        return;
    sql.keyset    = keyset;
    sql.apiOffset = 0;
    let parts = keysetParts(method);
    keyset.partOrders = parts.map(part => part.direction || order);
    if(method == 'getHistory')
        return;
    if(parts.length == 1){
        sql.where.offset     = ' AND ' + parts[0].sql + ' ' + keyset.op + ' ?';
        sql.where.offsetArgs = [keyset.value];
    } else {
        keyset.ops           = componentOps(parts, keyset.op, order);
        sql.where.offset     = ' AND (' + boundSql(parts, keyset.ops) + ')';
        sql.where.offsetArgs = boundArgs(keyset.values);
    }
}

// A keyset page reads the rows nearest its bound, walking away from it (before
// downward, after upward), so its continuation cursor never leaves the requested
// range; sortorder only decides how the page is shown (getData reverses it).
function keysetWalkOrder(sql, order){
    if(!sql.keyset)
        return order;
    let walk = (sql.keyset.op == '<') ? 'DESC' : 'ASC';
    sql.keysetReversed = (walk !== order);
    sql.keysetPartOrders = sql.keyset.partOrders.map(requested => {
        return sql.keysetReversed ? opposite(requested, 'ASC', 'DESC') : requested;
    });
    return walk;
}

module.exports = { KEYSET_METHODS, COMPOSITE_KEYSETS, keysetParts, keysetColumn, apiKeyset, keysetWalkOrder };
