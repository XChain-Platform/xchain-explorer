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
 * XChain Explorer - contract statistics
 *
 * One part of src/db/readers/contracts.js. Totals and rankings come from
 * stats_counts buckets. Every source read is an index walk, an IN list or a
 * window bounded by the block_time seek.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');
const {
    activationTime, declaresOwnerWithdraw, attachOwnerWithdrawRows, resolveContractNetwork
} = require('../../../contract/owner_withdraw.js');

const WINDOW_SECONDS = 30 * 86400;
const WEEK_SECONDS = 7 * 86400;

function number(value){
    return Number(value === null || value === undefined ? 0 : value);
}

function nullableNumber(value){
    return value === null || value === undefined ? null : Number(value);
}

function valueAt(counts, scope, bucket){
    return number(counts.values[scope] && counts.values[scope][bucket]);
}

async function readAnchor(db, config){
    const rows = await db.doQuery(config,
        `SELECT t.block_index, t.block_time,
                (SELECT bw.block_index FROM blocks bw
                    WHERE bw.block_time >= t.block_time - 2592000
                    ORDER BY bw.block_time ASC, bw.block_index ASC LIMIT 1) AS window_from
            FROM blocks t
            ORDER BY t.block_index DESC LIMIT 1`) || [];
    if(!rows.length) return { block: 0, time: 0, windowFrom: 0 };
    return {
        block: number(rows[0].block_index),
        time: number(rows[0].block_time),
        windowFrom: number(rows[0].window_from)
    };
}

function counterRequest(activation){
    return {
        scopes: ['contract_status', 'contract_feature'],
        pairs: [
            { scope: 'total', bucket: 'contracts' },
            { scope: 'total', bucket: 'contracts_valid' },
            { scope: 'total', bucket: 'contract_deployers' },
            { scope: 'total', bucket: 'contract_code_hashes' },
            { scope: 'total', bucket: 'contract_stakes' }
        ],
        ranges: [{ scope: 'contract_nooptin_time', from: '', to: activation }]
    };
}

function statusRows(counts){
    const values = counts.values.contract_status || {};
    return Object.keys(values).map(status => ({ status: status || 'unknown', count: number(values[status]) }))
        .sort((a, b) => b.count - a.count || (a.status < b.status ? -1 : a.status > b.status ? 1 : 0));
}

function preActivationCount(counts, activation){
    const values = counts.values.contract_nooptin_time || {};
    return Object.keys(values).filter(bucket => bucket < activation)
        .reduce((sum, bucket) => sum + number(values[bucket]), 0);
}

function contractCounters(counts, activation){
    return {
        contracts_total: valueAt(counts, 'total', 'contracts'),
        valid_total: valueAt(counts, 'total', 'contracts_valid'),
        by_status: statusRows(counts),
        deployers: valueAt(counts, 'total', 'contract_deployers'),
        code_hashes: valueAt(counts, 'total', 'contract_code_hashes'),
        features: {
            cooldown: valueAt(counts, 'contract_feature', 'cooldown'),
            owner_withdraw: valueAt(counts, 'contract_feature', 'owner_withdraw_optin') +
                preActivationCount(counts, activation),
            stake_rows: valueAt(counts, 'total', 'contract_stakes')
        }
    };
}

async function readTopLists(db, config, ready){
    const requests = [];
    if(ready.contract) requests.push({
        scope: 'contract_code', limit: 10, ties: 'last_index', from: 2
    });
    if(ready.execution) requests.push({
        scope: 'exec_contract_calls', limit: 5, ties: 'last_index'
    });
    if(!requests.length) return [];
    const batch = topBatchDb(db, requests.map(request => request.scope));
    const boards = await Promise.all(requests.map(request => readTopCounts(batch, config, request)));
    return boards.flatMap((rows, index) => rows.map(row => ({
        board: requests[index].scope, bucket: row.bucket, value: row.value, last_index: row.last_index
    })));
}

function topBatchDb(db, boards){
    const requests = [];
    return { doQuery(config, sql, args){
        return new Promise((resolve, reject) => {
            requests.push({ config, sql, args, resolve, reject, board: boards[requests.length] });
            if(requests.length !== boards.length) return;
            const statement = requests.map(request =>
                `(SELECT ? AS board, x.bucket, x.value, x.last_index FROM (${request.sql}) x)`
            ).join(' UNION ALL ');
            const statementArgs = requests.flatMap(request => [request.board, ...request.args]);
            db.doQuery(config, statement, statementArgs).then(rows => {
                for(const request of requests)
                    request.resolve((rows || []).filter(row => row.board === request.board));
            }).catch(error => {
                for(const request of requests) request.reject(error);
            });
        });
    } };
}

function splitTopRows(rows){
    const templates = rows.filter(row => row.board === 'contract_code')
        .sort((a, b) => number(b.value) - number(a.value) || number(b.last_index) - number(a.last_index))
        .slice(0, 10);
    const used = rows.filter(row => row.board === 'exec_contract_calls')
        .sort((a, b) => number(b.value) - number(a.value) || number(b.bucket) - number(a.bucket))
        .slice(0, 5);
    return { templates, used };
}

async function readExecutionDetails(db, config, used){
    if(!used.length) return { values: {}, lastIndex: {} };
    const pairs = [];
    const buckets = used.map(row => String(row.bucket));
    while(buckets.length < 5) buckets.push('-' + String(buckets.length + 1));
    for(const bucket of buckets){
        pairs.push({ scope: 'exec_contract_callers', bucket });
        pairs.push({ scope: 'exec_contract_last', bucket });
    }
    return await readStatsCounts(db, config, { pairs });
}

function placeholders(values){
    return values.map(() => '?').join(',');
}

function contractColumns(board){
    return `SELECT '${board}' AS board, m.action_index, m.code_hash, m.cooldown_blocks,
            m.meta_name, m.meta_version, a2.address AS source, m.block_index,
            b1.block_time AS timestamp, s1.status
        FROM contracts m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            INNER JOIN transactions t1 ON (t1.tx_index=a1.tx_index)
            INNER JOIN blocks b1 ON (b1.block_index=t1.block_index)
            LEFT JOIN index_addresses a2 ON (a2.id=COALESCE(a1.source_id, t1.source_id))
            LEFT JOIN index_statuses s1 ON (s1.id=m.status_id)`;
}

async function readContractRows(db, config, ids, lastActions){
    const args = [];
    const legs = [`(${contractColumns('newest')} ORDER BY m.action_index DESC LIMIT 5)`];
    if(ids.length){
        legs.push(`(${contractColumns('ids')} WHERE m.action_index IN (${placeholders(ids)}))`);
        args.push(...ids);
    }
    if(lastActions.length){
        legs.push(`(SELECT 'last' AS board, a1.action_index, NULL AS code_hash,
            NULL AS cooldown_blocks, NULL AS meta_name, NULL AS meta_version,
            NULL AS source, a1.block_index, b1.block_time AS timestamp, NULL AS status
            FROM actions a1 INNER JOIN blocks b1 ON (b1.block_index=a1.block_index)
            WHERE a1.action_index IN (${placeholders(lastActions)}))`);
        args.push(...lastActions);
    }
    return await db.doQuery(config, legs.join(' UNION ALL '), args) || [];
}

async function readWindow(db, config, fromBlock){
    return await db.doQuery(config,
        `(SELECT 'deploy' AS board, m.action_index AS item, b.block_time AS timestamp,
                1 AS n, NULL AS name
            FROM contracts m INNER JOIN blocks b ON (b.block_index=m.block_index)
            WHERE m.block_index >= ?)
        UNION ALL
        (SELECT 'call' AS board, e.contract_index AS item, NULL AS timestamp,
                COUNT(*) AS n, MAX(m.meta_name) AS name
            FROM contract_executions e
                LEFT JOIN contracts m ON (m.action_index=e.contract_index)
            WHERE e.block_index >= ? AND e.contract_index <> e.action_index
            GROUP BY e.contract_index)`, [fromBlock, fromBlock]) || [];
}

async function readOwnerEdge(db, config, activation){
    if(activation === null) return [];
    return await db.doQuery(config,
        `SELECT m.action_index, m.meta_json, m.block_index, b.block_time AS timestamp
            FROM contracts m INNER JOIN blocks b ON (b.block_index=m.block_index)
            WHERE m.block_index >= COALESCE((SELECT b0.block_index FROM blocks b0
                    WHERE b0.block_time >= ? ORDER BY b0.block_time ASC, b0.block_index ASC LIMIT 1), 0)
              AND m.block_index < COALESCE((SELECT b2.block_index FROM blocks b2
                    WHERE b2.block_time > ? ORDER BY b2.block_time ASC, b2.block_index ASC LIMIT 1),
                    18446744073709551615)`,
        [activation, activation + 7200]) || [];
}

function mapRows(rows, board, key){
    return new Map(rows.filter(row => row.board === board).map(row => [number(row[key]), row]));
}

function newestRows(rows){
    return rows.filter(row => row.board === 'newest')
        .sort((a, b) => number(b.action_index) - number(a.action_index)).slice(0, 5)
        .map((row, index) => ({
            rank: index + 1, contract_index: number(row.action_index), name: row.meta_name,
            version: row.meta_version, source: row.source, block_index: number(row.block_index),
            block_time: number(row.timestamp), status: row.status === null ? null : String(row.status)
        }));
}

function templateRows(top, rows){
    const contracts = mapRows(rows, 'ids', 'action_index');
    return top.map((item, index) => {
        const row = contracts.get(number(item.last_index));
        return {
            rank: index + 1, code_hash: String(item.bucket), name: row ? row.meta_name : null,
            deploys: number(item.value), cooldown_blocks: row ? nullableNumber(row.cooldown_blocks) : null
        };
    });
}

function mostUsedRows(top, details, rows){
    const contracts = mapRows(rows, 'ids', 'action_index');
    const actions = mapRows(rows, 'last', 'action_index');
    return top.map((item, index) => {
        const id = number(item.bucket);
        const last = valueAt(details, 'exec_contract_last', String(item.bucket));
        const action = actions.get(last);
        return {
            rank: index + 1, contract_index: id,
            name: contracts.has(id) ? contracts.get(id).meta_name : null,
            calls: number(item.value), callers: valueAt(details, 'exec_contract_callers', String(item.bucket)),
            last_block: action ? number(action.block_index) : 0,
            last_time: action ? number(action.timestamp) : 0
        };
    });
}

function deploySummary(rows, toTime, newest){
    const deploys = rows.filter(row => row.board === 'deploy');
    const times = deploys.map(row => number(row.timestamp));
    return {
        d7: times.filter(time => time >= toTime - WEEK_SECONDS).length,
        d30: deploys.length,
        newest_time: newest.length ? newest[0].block_time : null
    };
}

function recentCalls(rows){
    const calls = rows.filter(row => row.board === 'call').map(row => ({
        contract_index: number(row.item), calls: number(row.n), name: row.name === undefined ? null : row.name
    }));
    calls.sort((a, b) => b.calls - a.calls || b.contract_index - a.contract_index);
    const total = calls.reduce((sum, row) => sum + row.calls, 0);
    const first = calls[0];
    return {
        calls: total, contracts: calls.length,
        top: first ? {
            contract_index: first.contract_index,
            name: first.name,
            calls: first.calls
        } : null
    };
}

function emptyContractSections(){
    return {
        contracts_total: null, valid_total: null, by_status: null,
        deployers: null, code_hashes: null, features: null, templates: null
    };
}

async function ownerEdgeCount(db, config, ready, network, activation){
    if(!ready) return 0;
    const rows = await readOwnerEdge(db, config, activation);
    const undecided = rows.filter(row => !declaresOwnerWithdraw(row.meta_json));
    await attachOwnerWithdrawRows(db, config, undecided, network);
    return undecided.filter(row => row.owner_withdraw === true).length;
}

function bodyFrom(parts){
    const contract = parts.contractReady ? parts.contract : emptyContractSections();
    return {
        coin: String(parts.config.coin),
        tip: { block: parts.anchor.block, time: parts.anchor.time },
        window: { days: 30, from_time: parts.anchor.time ? parts.anchor.time - WINDOW_SECONDS : 0,
            to_time: parts.anchor.time },
        contracts_total: contract.contracts_total, valid_total: contract.valid_total,
        by_status: contract.by_status, deployers: contract.deployers, code_hashes: contract.code_hashes,
        deploys: parts.deploys, features: contract.features, newest: parts.newest,
        most_used: parts.executionReady ? parts.mostUsed : null,
        recent_calls: parts.recent, templates: contract.templates,
        counting: parts.counting
    };
}

async function loadContractStats(db, config){
    const readiness = await statsReadiness(db, config, ['contract', 'execution']);
    const anchor = await readAnchor(db, config);
    const network = await resolveContractNetwork(db, config);
    const activation = activationTime(network);
    const activationBucket = String(activation === null ? 0 : activation).padStart(12, '0');
    const counts = readiness.ready.contract
        ? await readStatsCounts(db, config, counterRequest(activationBucket)) : null;
    const top = splitTopRows(await readTopLists(db, config, readiness.ready));
    const details = readiness.ready.execution
        ? await readExecutionDetails(db, config, top.used) : { values: {}, lastIndex: {} };
    const lastActions = top.used.map(row => valueAt(details, 'exec_contract_last', String(row.bucket)))
        .filter(value => value > 0);
    const ids = Array.from(new Set(top.templates.map(row => number(row.last_index))
        .concat(top.used.map(row => number(row.bucket))))).filter(value => value > 0);
    const rows = await readContractRows(db, config, ids, lastActions);
    const windowRows = await readWindow(db, config, anchor.windowFrom);
    const edge = await ownerEdgeCount(db, config, readiness.ready.contract, network, activation);
    const contract = counts ? contractCounters(counts, activationBucket) : null;
    if(contract){
        contract.features.owner_withdraw += edge;
        contract.templates = templateRows(top.templates, rows);
    }
    const newest = newestRows(rows);
    return bodyFrom({ config, anchor, counting: readiness.counting.slice().sort(),
        contractReady: readiness.ready.contract, executionReady: readiness.ready.execution,
        contract, deploys: deploySummary(windowRows, anchor.time, newest), newest,
        mostUsed: mostUsedRows(top.used, details, rows), recent: recentCalls(windowRows) });
}

class ContractStatsReaders {
    // Contract summary for one coin. Totals and rankings are stats_counts buckets;
    // every source read is an index walk, an IN list or a window bounded by the
    // block_time seek. One shared promise collapses simultaneous cold requests.
    async getContractStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_CONTRACT_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._contractStatsCache) this._contractStatsCache = {};
        if(!this._contractStatsLoads) this._contractStatsLoads = {};
        const cached = this._contractStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._contractStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadContractStats(this, config).then(body => {
            this._contractStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._contractStatsLoads[coin] = { key, promise };
        try { return await promise; }
        finally {
            if(this._contractStatsLoads[coin] && this._contractStatsLoads[coin].promise === promise)
                delete this._contractStatsLoads[coin];
        }
    }
}

module.exports = ContractStatsReaders.prototype;
