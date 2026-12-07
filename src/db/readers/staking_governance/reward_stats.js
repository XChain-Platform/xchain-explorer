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
 * XChain Explorer - validator reward summary statistics
 *
 * One part of src/db/readers/staking_governance.js. The all-time and daily
 * sections read the indexer's reward counters. The rolling window is the only
 * validator_rewards read and starts at an indexed block boundary.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts } = require('../../stats_counts.js');

const DAY_SECONDS = 86400;
const DAILY_DAYS = 100;
const WINDOW_SECONDS = 7 * DAY_SECONDS;

async function rewardWindowAnchor(db, config, fromTime){
    const rows = await db.doQuery(config,
        `SELECT COALESCE(
                (SELECT b.block_index FROM blocks b
                    WHERE b.block_time >= ?
                    ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1),
                (SELECT t.block_index + 1 FROM blocks t
                    ORDER BY t.block_index DESC LIMIT 1),
                1
            ) AS block_index`, [fromTime]) || [];
    return rows.length ? Number(rows[0].block_index) : 1;
}

async function rewardWindows(db, config, now, anchorBlock){
    const rows = await db.doQuery(config,
        `SELECT COUNT(*) AS rewards_7d,
                SUM(b1.block_time >= ?) AS rewards_24h
            FROM validator_rewards m
                INNER JOIN blocks b1 ON (b1.block_index=m.block_index)
            WHERE m.block_index >= ?`, [now - DAY_SECONDS, anchorBlock]) || [];
    const row = rows[0] || {};
    return {
        rewards_24h: Number(row.rewards_24h || 0),
        rewards_7d: Number(row.rewards_7d || 0)
    };
}

function rewardTypes(db, values){
    const counts = values.reward_type_count || {};
    const amounts = values.reward_type_amount || {};
    return Object.keys(counts).map(rewardType => ({
        reward_type: rewardType,
        rewards: Number(counts[rewardType] || 0),
        amount: String(db.util.plainDecimal(amounts[rewardType] || '0'))
    })).sort((a, b) => b.rewards - a.rewards ||
        (a.reward_type < b.reward_type ? -1 : (a.reward_type > b.reward_type ? 1 : 0)));
}

function dailyRewardTotals(values, windowDay, todayDay){
    const totals = new Map();
    for(const [bucket, value] of Object.entries(values.reward_day || {})){
        const separator = bucket.indexOf(':');
        if(separator < 1) continue;
        const day = Number(bucket.slice(0, separator));
        if(!Number.isInteger(day) || day < windowDay || day >= todayDay) continue;
        totals.set(day, (totals.get(day) || 0) + Number(value || 0));
    }
    return Array.from({ length: DAILY_DAYS }, (unused, index) => {
        const day = windowDay + index;
        return {
            day: new Date(day * DAY_SECONDS * 1000).toISOString().slice(0, 10),
            rewards: totals.get(day) || 0
        };
    });
}

async function rewardCounters(db, config, windowDay, todayDay){
    const counts = await readStatsCounts(db, config, {
        scopes: ['reward_type_count', 'reward_type_amount'],
        pairs: [{ scope: 'total', bucket: 'rewards' }],
        ranges: [
            { scope: 'reward_day', from: String(windowDay) + ':' },
            { scope: 'reward_day_amount', from: String(windowDay) + ':' }
        ]
    });
    const values = counts.values;
    return {
        rewards: Number(values.total && values.total.rewards || 0),
        by_type: rewardTypes(db, values),
        daily: dailyRewardTotals(values, windowDay, todayDay)
    };
}

class StakingRewardStatsReaders {
    async getRewardStats(config){
        const now = Math.floor(Date.now() / 1000);
        const todayStart = Math.floor(now / DAY_SECONDS) * DAY_SECONDS;
        const windowStart = todayStart - DAILY_DAYS * DAY_SECONDS;
        const windowDay = windowStart / DAY_SECONDS;
        const todayDay = todayStart / DAY_SECONDS;
        const readiness = await statsReadiness(this, config, ['reward']);
        const anchorBlock = await rewardWindowAnchor(this, config, now - WINDOW_SECONDS);
        let counters = { rewards: null, by_type: null, daily: null };
        if(readiness.ready.reward)
            counters = await rewardCounters(this, config, windowDay, todayDay);
        const windows = await rewardWindows(this, config, now, anchorBlock);
        return [{
            rewards: counters.rewards,
            rewards_24h: windows.rewards_24h,
            rewards_7d: windows.rewards_7d,
            by_type: counters.by_type,
            daily: counters.daily,
            days: DAILY_DAYS,
            counting: readiness.counting
        }];
    }
}

module.exports = StakingRewardStatsReaders.prototype;
