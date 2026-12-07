/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
 * XChain Explorer - address activity statistics
 *
 * One part of src/db/readers/entities.js. Address totals come from the
 * indexer-maintained stats counters and sender summary indexes.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../../stats_read_model.js');
const { readStatsCounts } = require('../../../stats_counts.js');

const ACTIVE_WINDOWS = [86400, 604800, 2592000, 7776000];

async function addressStatsAnchor(db, config){
    const rows = await db.doQuery(config,
        `SELECT t.block_index, t.block_time,
                (SELECT bl.block_time FROM actions al
                    INNER JOIN blocks bl ON (bl.block_index=al.block_index)
                    WHERE al.source_id IS NOT NULL
                    ORDER BY al.action_index DESC LIMIT 1) AS last_action_time
            FROM blocks t ORDER BY t.block_index DESC LIMIT 1`) || [];
    if(!rows.length) return null;
    return {
        block: Number(rows[0].block_index),
        time: Number(rows[0].block_time),
        lastActionTime: nullableNumber(rows[0].last_action_time)
    };
}

async function addressStatsCounts(db, config){
    const counts = await readStatsCounts(db, config, {
        pairs: [
            { scope: 'total', bucket: 'addresses_used' },
            { scope: 'total', bucket: 'addresses_registered' }
        ]
    });
    const total = counts.values.total || {};
    return {
        used: integer(total.addresses_used),
        registered: integer(total.addresses_registered)
    };
}

async function addressStatsActive(db, config, tipTime){
    const cutoffs = ACTIVE_WINDOWS.map(seconds => tipTime - seconds);
    const rows = await db.doQuery(config,
        `SELECT SUM(s.last_time >= ?) AS h24,
                SUM(s.last_time >= ?) AS d7,
                SUM(s.last_time >= ?) AS d30,
                COUNT(*) AS d90,
                (SELECT f.first_time FROM stats_address f
                    ORDER BY f.first_action_index ASC LIMIT 1) AS first_action_time
            FROM stats_address s WHERE s.last_time >= ?`, cutoffs) || [];
    const row = rows[0] || {};
    return {
        firstActionTime: nullableNumber(row.first_action_time),
        active: {
            h24: integer(row.h24),
            d7: integer(row.d7),
            d30: integer(row.d30),
            d90: integer(row.d90)
        }
    };
}

async function addressStatsNewest(db, config){
    return await db.doQuery(config,
        `SELECT s.source_id, s.first_action_index AS first_index,
                s.first_block_index AS first_block, s.first_time,
                ia.address, ix.action AS first_action
            FROM stats_address s
                INNER JOIN index_addresses ia ON (ia.id=s.source_id)
                INNER JOIN actions a0 ON (a0.action_index=s.first_action_index)
                LEFT JOIN index_actions ix ON (ix.id=a0.action_id)
            ORDER BY s.first_action_index DESC LIMIT 6`) || [];
}

async function addressStatsActionCounts(db, config, sourceIds){
    const placeholders = sourceIds.length ? sourceIds.map(() => '?').join(',') : 'NULL';
    return await db.doQuery(config,
        `SELECT a.source_id, COUNT(*) AS actions FROM actions a
            WHERE a.source_id IN (${placeholders}) GROUP BY a.source_id`, sourceIds) || [];
}

function integer(value){
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function nullableNumber(value){
    return value === null || value === undefined ? null : integer(value);
}

function baseBody(config, anchor, values){
    return {
        coin: String(config.coin),
        tip: anchor === null ? { block: 0, time: 0 } : { block: anchor.block, time: anchor.time },
        used_total: values.used,
        registered_total: values.registered,
        first_action_time: values.firstActionTime,
        last_action_time: anchor === null ? null : anchor.lastActionTime,
        active: values.active,
        newest: values.newest,
        counting: values.counting
    };
}

function emptyReadyBody(config, anchor, counting, counts = { used: 0, registered: 0 }){
    return baseBody(config, anchor, {
        used: counts.used,
        registered: counts.registered,
        firstActionTime: null,
        active: { h24: 0, d7: 0, d30: 0, d90: 0 },
        newest: [],
        counting
    });
}

function countingBody(config, anchor, counting){
    return baseBody(config, anchor, {
        used: null,
        registered: null,
        firstActionTime: null,
        active: null,
        newest: null,
        counting
    });
}

function newestRows(rows, actionRows){
    const counts = new Map(actionRows.map(row => [Number(row.source_id), integer(row.actions)]));
    return rows.map((row, index) => ({
        rank: index + 1,
        address: String(row.address),
        first_action: row.first_action === null || row.first_action === undefined
            ? null : String(row.first_action),
        first_block: integer(row.first_block),
        first_time: nullableNumber(row.first_time),
        actions: counts.get(Number(row.source_id)) || 0
    }));
}

async function loadAddressStats(db, config){
    const readiness = await statsReadiness(db, config, ['address']);
    const anchor = await addressStatsAnchor(db, config);
    if(!readiness.ready.address) return countingBody(config, anchor, readiness.counting);
    if(anchor === null) return emptyReadyBody(config, anchor, readiness.counting);

    const counts = await addressStatsCounts(db, config);
    if(counts.used === 0) return emptyReadyBody(config, anchor, readiness.counting, counts);

    const activity = await addressStatsActive(db, config, anchor.time);
    const rows = await addressStatsNewest(db, config);
    const actionRows = await addressStatsActionCounts(db, config,
        rows.map(row => Number(row.source_id)));
    return baseBody(config, anchor, {
        used: counts.used,
        registered: counts.registered,
        firstActionTime: activity.firstActionTime,
        active: activity.active,
        newest: newestRows(rows, actionRows),
        counting: readiness.counting
    });
}

class EntityAddressStatsReaders {
    // Address summary for one coin. Every figure but the tip and newest action
    // reads stats_address indexes or stats_counts. One shared promise collapses
    // simultaneous cold requests.
    async getAddressStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_ADDRESS_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._addressStatsCache) this._addressStatsCache = {};
        if(!this._addressStatsLoads) this._addressStatsLoads = {};
        const cached = this._addressStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._addressStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadAddressStats(this, config).then(body => {
            this._addressStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._addressStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._addressStatsLoads[coin] && this._addressStatsLoads[coin].promise === promise)
                delete this._addressStatsLoads[coin];
        }
    }
}

module.exports = EntityAddressStatsReaders.prototype;
