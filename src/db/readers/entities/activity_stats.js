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
 * XChain Explorer - action activity statistics
 *
 * One part of src/db/readers/entities.js. The response uses bounded action
 * ranges and the indexer-maintained address sender summary.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');

const DAY_SECONDS = 86400;
const WINDOW_DAYS = 30;

async function activityAnchor(db, config){
    const rows = await db.doQuery(config,
        `SELECT t.block_index, t.block_time,
                (SELECT b1.block_index FROM blocks b1
                    WHERE b1.block_time >= t.block_time - 86400
                    ORDER BY b1.block_time ASC, b1.block_index ASC LIMIT 1) AS block_24h,
                (SELECT b2.block_index FROM blocks b2
                    WHERE b2.block_time >= t.block_time - 604800
                    ORDER BY b2.block_time ASC, b2.block_index ASC LIMIT 1) AS block_7d,
                (SELECT b3.block_index FROM blocks b3
                    WHERE b3.block_time >= (FLOOR(t.block_time / 86400) - 29) * 86400
                    ORDER BY b3.block_time ASC, b3.block_index ASC LIMIT 1) AS block_30d
            FROM blocks t ORDER BY t.block_index DESC LIMIT 1`) || [];
    if(!rows.length) return null;
    const row = rows[0];
    const block = Number(row.block_index);
    const bound = value => value === null || value === undefined ? block + 1 : Number(value);
    return {
        block,
        time: Number(row.block_time),
        block24h: bound(row.block_24h),
        block7d: bound(row.block_7d),
        block30d: bound(row.block_30d)
    };
}

async function activityMix(db, config, fromBlock){
    return await db.doQuery(config,
        `SELECT ia.action AS action, FLOOR(b.block_time / 86400) AS day,
                COUNT(*) AS actions
            FROM actions a1
                INNER JOIN blocks b ON (b.block_index=a1.block_index)
                INNER JOIN index_actions ia ON (ia.id=a1.action_id)
            WHERE a1.block_index >= ?
            GROUP BY ia.action, day`, [fromBlock]) || [];
}

async function activityRecent(db, config, anchor){
    const rows = await db.doQuery(config,
        `SELECT COUNT(*) AS actions_30d,
                SUM(a1.block_index >= ?) AS actions_7d,
                SUM(a1.block_index >= ?) AS actions_24h
            FROM actions a1 WHERE a1.block_index >= ?`,
        [anchor.block7d, anchor.block24h, anchor.block30d]) || [];
    return rows[0] || {};
}

async function activitySenders(db, config, fromTime, toTime){
    const rows = await db.doQuery(config,
        `SELECT COUNT(*) AS senders_30d,
                SUM(s.last_time >= ?) AS senders_7d,
                SUM(s.last_time >= ?) AS senders_24h
            FROM stats_address s WHERE s.last_time >= ?`,
        [toTime - 604800, toTime - 86400, fromTime]) || [];
    return rows[0] || {};
}

function integer(value){
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number) : 0;
}

function buildBreakdown(rows, fromTime){
    const days = Array.from({ length: WINDOW_DAYS }, (unused, index) => ({
        t: fromTime + index * DAY_SECONDS,
        count: 0
    }));
    const types = new Map();
    const firstDay = Math.floor(fromTime / DAY_SECONDS);
    for(const row of rows){
        const count = integer(row.actions);
        const index = Math.max(0, Math.min(WINDOW_DAYS - 1, integer(row.day) - firstDay));
        days[index].count += count;
        const action = String(row.action);
        types.set(action, (types.get(action) || 0) + count);
    }
    const byType = Array.from(types, ([action, count]) => ({ action, count }));
    byType.sort((left, right) => right.count - left.count || left.action.localeCompare(right.action));
    return { byType, days };
}

function emptyBody(config, counting){
    return {
        coin: String(config.coin),
        tip: { block: 0, time: 0 },
        window: { days: WINDOW_DAYS, from_time: 0, to_time: 0 },
        recent: {
            h24: { actions: 0, senders: counting.includes('address') ? null : 0 },
            d7: { actions: 0, senders: counting.includes('address') ? null : 0 },
            d30: { actions: 0, senders: counting.includes('address') ? null : 0 }
        },
        by_type: [],
        days: [],
        counting
    };
}

async function loadActivityStats(db, config){
    const readiness = await statsReadiness(db, config, ['address']);
    const anchor = await activityAnchor(db, config);
    if(anchor === null) return emptyBody(config, readiness.counting);
    const fromTime = (Math.floor(anchor.time / DAY_SECONDS) - 29) * DAY_SECONDS;
    const mix = await activityMix(db, config, anchor.block30d);
    const recent = await activityRecent(db, config, anchor);
    const senders = readiness.ready.address
        ? await activitySenders(db, config, fromTime, anchor.time) : {};
    const breakdown = buildBreakdown(mix, fromTime);
    const sender = key => readiness.ready.address ? integer(senders[key]) : null;
    return {
        coin: String(config.coin),
        tip: { block: anchor.block, time: anchor.time },
        window: { days: WINDOW_DAYS, from_time: fromTime, to_time: anchor.time },
        recent: {
            h24: { actions: integer(recent.actions_24h), senders: sender('senders_24h') },
            d7: { actions: integer(recent.actions_7d), senders: sender('senders_7d') },
            d30: { actions: integer(recent.actions_30d), senders: sender('senders_30d') }
        },
        by_type: breakdown.byType,
        days: breakdown.days,
        counting: readiness.counting
    };
}

const EntityActivityStatsReaders = class EntityActivityStatsReaders {
    // Anchors are block_time index seeks; action statements read only the last
    // 30 days by block range, and senders use stats_address's last_time index.
    async getActivityStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_ACTIVITY_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._activityStatsCache) this._activityStatsCache = {};
        if(!this._activityStatsLoads) this._activityStatsLoads = {};
        const cached = this._activityStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._activityStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadActivityStats(this, config).then(body => {
            this._activityStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._activityStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._activityStatsLoads[coin] && this._activityStatsLoads[coin].promise === promise)
                delete this._activityStatsLoads[coin];
        }
    }
};

module.exports = EntityActivityStatsReaders.prototype;
