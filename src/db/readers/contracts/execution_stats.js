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
 * XChain Explorer - contract execution landing statistics
 *
 * One part of src/db/readers/contracts.js. Part 2 composes this prototype
 * into the contract reader after its route and response contract are ready.
 *
 * Every all-time figure is a stats_counts bucket. Recent calls are bounded
 * by the block_time seek, and the largest call is one gas_used index walk.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');

const TIP_SQL = `SELECT
                    b.block_index,
                    b.block_time,
                    (SELECT b24.block_index FROM blocks b24
                     WHERE b24.block_time >= b.block_time - ?
                     ORDER BY b24.block_time ASC, b24.block_index ASC LIMIT 1) AS h24_block,
                    (SELECT b30.block_index FROM blocks b30
                     WHERE b30.block_time >= b.block_time - ?
                     ORDER BY b30.block_time ASC, b30.block_index ASC LIMIT 1) AS d30_block
                FROM blocks b
                ORDER BY b.block_index DESC
                LIMIT 1`;

const RECENT_SQL = `SELECT
                        SUM(m.block_index >= ?) AS h24,
                        COUNT(*) AS d30,
                        MAX(b1.block_time) AS newest_time
                    FROM contract_executions m
                    INNER JOIN blocks b1 ON (b1.block_index=m.block_index)
                    WHERE m.block_index >= ?
                      AND (m.method_name IS NULL OR m.method_name <> 'constructor')`;

const LARGEST_SQL = `(SELECT
                        'largest' AS row_kind,
                        m.gas_used,
                        m.method_name AS method,
                        m.contract_index,
                        c1.meta_name AS contract_name,
                        m.action_index,
                        NULL AS newest_time
                    FROM contract_executions m
                    LEFT JOIN contracts c1 ON (c1.action_index=m.contract_index)
                    ORDER BY m.gas_used DESC, m.action_index DESC
                    LIMIT 1)`;

const NEWEST_SQL = `(SELECT
                        'newest' AS row_kind,
                        NULL AS gas_used,
                        NULL AS method,
                        NULL AS contract_index,
                        NULL AS contract_name,
                        NULL AS action_index,
                        b1.block_time AS newest_time
                    FROM contract_executions m
                    INNER JOIN blocks b1 ON (b1.block_index=m.block_index)
                    WHERE m.method_name IS NULL OR m.method_name <> 'constructor'
                    ORDER BY m.action_index DESC
                    LIMIT 1)`;

function integer(value){
    return value == null ? 0 : Number(value);
}

function counter(stats, scope, bucket){
    const values = stats.values[scope];
    return values && Object.prototype.hasOwnProperty.call(values, bucket) ? values[bucket] : '0';
}

function statusCounts(stats){
    const out = { valid: 0, reverted: 0, invalid: 0, failed: 0, out_of_resource: 0, other: 0 };
    const rows = stats.values.exec_status || {};
    for(const [status, value] of Object.entries(rows)){
        let bucket = Object.prototype.hasOwnProperty.call(out, status) ? status : 'other';
        if(status.startsWith('invalid')) bucket = 'invalid';
        out[bucket] += integer(value);
    }
    return out;
}

function rankedMethods(rows){
    const methods = new Map();
    for(const row of rows || []){
        if(row.bucket == null || row.bucket === 'constructor') continue;
        const method = String(row.bucket);
        const prior = methods.get(method) || { method, count: 0, last_index: 0 };
        prior.count += integer(row.value);
        prior.last_index = Math.max(prior.last_index, integer(row.last_index));
        methods.set(method, prior);
    }
    return Array.from(methods.values())
        .sort((a, b) => (b.count - a.count) || (b.last_index - a.last_index))
        .slice(0, 20);
}

function emptyBody(coin, counting){
    return {
        coin, tip: { block: 0, time: 0 }, total: 0,
        recent: { h24: 0, d30: 0, newest_time: null },
        by_status: { valid: 0, reverted: 0, invalid: 0, failed: 0, out_of_resource: 0, other: 0 },
        gas: { total: '0', largest: null }, callers: 0,
        constructor_calls: 0, methods: [], counting,
    };
}

async function readAllTime(db, config){
    const stats = await readStatsCounts(db, config, {
        scopes: ['exec_status'],
        pairs: [
            { scope: 'total', bucket: 'executions' },
            { scope: 'total', bucket: 'exec_gas' },
            { scope: 'total', bucket: 'exec_callers' },
            { scope: 'total', bucket: 'exec_constructor' },
        ],
    });
    const methods = await readTopCounts(db, config,
        { scope: 'exec_method', limit: 20, ties: 'last_index' });
    return { stats, methods };
}

function allTimeSections(allTime){
    if(allTime === null)
        return { total: null, byStatus: null, gasTotal: null, callers: null, constructors: null, methods: null };
    return {
        total: integer(counter(allTime.stats, 'total', 'executions')),
        byStatus: statusCounts(allTime.stats),
        gasTotal: String(counter(allTime.stats, 'total', 'exec_gas')),
        callers: integer(counter(allTime.stats, 'total', 'exec_callers')),
        constructors: integer(counter(allTime.stats, 'total', 'exec_constructor')),
        methods: rankedMethods(allTime.methods),
    };
}

async function readLargest(db, config, needsNewest){
    const sql = needsNewest ? LARGEST_SQL + '\nUNION ALL\n' + NEWEST_SQL : LARGEST_SQL;
    const rows = await db.doQuery(config, sql);
    const largest = (rows || []).find(row => row.row_kind === 'largest');
    const newest = (rows || []).find(row => row.row_kind === 'newest');
    return {
        largest: largest ? {
            gas_used: String(largest.gas_used), method: largest.method == null ? null : String(largest.method),
            contract_index: integer(largest.contract_index),
            contract_name: largest.contract_name == null ? null : String(largest.contract_name),
            action_index: integer(largest.action_index),
        } : null,
        newestTime: newest && newest.newest_time != null ? integer(newest.newest_time) : null,
    };
}

function buildBody(coin, tipRow, sections, recentRow, detail, counting){
    const newest = recentRow.newest_time == null ? detail.newestTime : integer(recentRow.newest_time);
    return {
        coin,
        tip: { block: integer(tipRow.block_index), time: integer(tipRow.block_time) },
        total: sections.total,
        recent: { h24: integer(recentRow.h24), d30: integer(recentRow.d30), newest_time: newest },
        by_status: sections.byStatus,
        gas: { total: sections.gasTotal, largest: detail.largest },
        callers: sections.callers,
        constructor_calls: sections.constructors,
        methods: sections.methods,
        counting,
    };
}

async function loadExecutionStats(db, config, readiness){
    const tipRows = await db.doQuery(config, TIP_SQL, [86400, 2592000]);
    if(!tipRows || !tipRows.length) return emptyBody(config.coin, readiness.counting);
    const tip = tipRows[0];
    const allTime = readiness.ready.execution ? await readAllTime(db, config) : null;
    const recentRows = await db.doQuery(config, RECENT_SQL, [tip.h24_block, tip.d30_block]);
    const recent = recentRows && recentRows[0] ? recentRows[0] : {};
    const detail = await readLargest(db, config, integer(recent.d30) === 0);
    return buildBody(config.coin, tip, allTimeSections(allTime), recent, detail, readiness.counting);
}

const ContractExecutionStatsReaders = class ContractExecutionStatsReaders {
    async getExecutionStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_EXECUTION_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._executionStatsCache) this._executionStatsCache = {};
        if(!this._executionStatsLoads) this._executionStatsLoads = {};
        const cached = this._executionStatsCache[coin];
        if(cached && cached.key === key && (Date.now() - cached.at) < ttl) return [cached.body];
        const active = this._executionStatsLoads[coin];
        if(active && active.key === key) return [await active.promise];
        const promise = statsReadiness(this, config, ['execution'])
            .then(readiness => loadExecutionStats(this, config, readiness));
        this._executionStatsLoads[coin] = { key, promise };
        try {
            const body = await promise;
            this._executionStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        } finally {
            if(this._executionStatsLoads[coin] && this._executionStatsLoads[coin].promise === promise)
                delete this._executionStatsLoads[coin];
        }
    }
};

module.exports = ContractExecutionStatsReaders.prototype;
