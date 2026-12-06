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
 * XChain Explorer - the token leaderboards
 *
 * One part of src/db/readers/entities.js. Every persisted ranking reads
 * stats_token backward by index. The only source-table range read is the
 * seven-day activity window, driven by actions.block_index.
 *
 * Authored as a class body whose prototype is exported, like every other
 * family under src/db/: `this` is the Database instance at call time.
 *
 ********************************************************************/

'use strict';

const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts } = require('../../stats_counts.js');

const WINDOW_SECONDS = 7 * 86400;
const BOARD_LIMIT = 10;

async function tokenStatsAnchor(db, config){
    const rows = await db.doQuery(config,
        `SELECT t.block_index, t.block_time,
                (SELECT bw.block_index FROM blocks bw
                    WHERE bw.block_time >= t.block_time - 604800
                    ORDER BY bw.block_time ASC, bw.block_index ASC LIMIT 1) AS window_from
            FROM blocks t
            ORDER BY t.block_index DESC LIMIT 1`) || [];
    if(!rows.length) return { block: 0, time: 0, windowFrom: null };
    return {
        block: Number(rows[0].block_index),
        time: Number(rows[0].block_time),
        windowFrom: rows[0].window_from === null || rows[0].window_from === undefined
            ? null : Number(rows[0].window_from)
    };
}

async function tokenStatsBoards(db, config){
    return await db.doQuery(config,
        `(SELECT 'held' AS board, s.tick_id, s.holders AS n
            FROM stats_token s WHERE s.holders > 0
            ORDER BY s.holders DESC, s.tick_id DESC LIMIT 10)
        UNION ALL
        (SELECT 'dispensed' AS board, s.tick_id, s.dispenses_valid AS n
            FROM stats_token s WHERE s.dispenses_valid > 0
            ORDER BY s.dispenses_valid DESC, s.tick_id DESC LIMIT 10)
        UNION ALL
        (SELECT 'supply' AS board, s.tick_id, s.supply_num AS n
            FROM stats_token s
            ORDER BY s.supply_num DESC, s.tick_id DESC LIMIT 10)`) || [];
}

async function tokenStatsActivity(db, config, fromTime, windowFrom){
    return await db.doQuery(config,
        `SELECT ma.id AS tick_id, FLOOR((b.block_time - ?) / 86400) AS day,
                COUNT(DISTINCT a1.action_index) AS actions
            FROM actions a1
                INNER JOIN mappings_actions ma ON (ma.action_index=a1.action_index AND ma.type_id=1)
                INNER JOIN blocks b ON (b.block_index=a1.block_index)
            WHERE a1.block_index >= ?
            GROUP BY ma.id, day`, [fromTime, windowFrom]) || [];
}

async function tokenStatsTokens(db, config, tickIds){
    const columns = `m.tick_id, m.action_index, t.tick, m.supply, m.max_supply,
            m.decimals, a0.block_index, b0.block_time`;
    const joins = `INNER JOIN index_tickers t ON (t.id=m.tick_id)
            LEFT JOIN actions a0 ON (a0.action_index=m.action_index)
            LEFT JOIN blocks b0 ON (b0.block_index=a0.block_index)`;
    let sql = `(SELECT 'new' AS board, ${columns}
        FROM tokens m ${joins}
        ORDER BY m.action_index DESC LIMIT 10)`;
    const args = [];
    if(tickIds.length){
        sql += ` UNION ALL (SELECT 'ids' AS board, ${columns}
            FROM tokens m ${joins}
            WHERE m.tick_id IN (${tickIds.map(() => '?').join(',')}))`;
        args.push(...tickIds);
    }
    return await db.doQuery(config, sql, args) || [];
}

function unsignedDecimal(value){
    let text = String(value === null || value === undefined ? 0 : value).trim();
    if(!/^\d+(?:\.\d+)?$/.test(text)) return { whole: '0', fraction: '' };
    let [whole, fraction = ''] = text.split('.');
    whole = whole.replace(/^0+(?=\d)/, '');
    fraction = fraction.replace(/0+$/, '');
    return { whole, fraction };
}

function compareUnsigned(a, b){
    const left = unsignedDecimal(a);
    const right = unsignedDecimal(b);
    if(left.whole.length !== right.whole.length) return left.whole.length - right.whole.length;
    if(left.whole !== right.whole) return left.whole > right.whole ? 1 : -1;
    const width = Math.max(left.fraction.length, right.fraction.length);
    const lf = left.fraction.padEnd(width, '0');
    const rf = right.fraction.padEnd(width, '0');
    return lf === rf ? 0 : (lf > rf ? 1 : -1);
}

function sortStatsBoard(rows){
    return rows.sort((a, b) => compareUnsigned(b.n, a.n) || Number(b.tick_id) - Number(a.tick_id));
}

function compactBoards(rows){
    const out = { held: [], dispensed: [], supply: [] };
    for(const row of rows || []) if(out[row.board]) out[row.board].push(row);
    for(const board of Object.keys(out)) out[board] = sortStatsBoard(out[board]).slice(0, BOARD_LIMIT);
    return out;
}

function compactActivity(rows){
    const byTick = new Map();
    for(const row of rows || []){
        const tickId = Number(row.tick_id);
        if(!byTick.has(tickId)) byTick.set(tickId, Array(7).fill(0));
        const day = Math.max(0, Math.min(6, Number(row.day) || 0));
        byTick.get(tickId)[day] += Number(row.actions) || 0;
    }
    return Array.from(byTick, ([tickId, daily]) => ({
        tick_id: tickId,
        daily,
        actions: daily.reduce((sum, value) => sum + value, 0)
    })).sort((a, b) => b.actions - a.actions || a.tick_id - b.tick_id).slice(0, BOARD_LIMIT);
}

function tokenFields(db, row){
    return {
        tick: String(row.tick),
        supply: String(db.util.plainDecimal(row.supply)),
        max_supply: String(db.util.plainDecimal(row.max_supply)),
        decimals: Number(row.decimals),
        block_index: row.block_index === null || row.block_index === undefined ? null : Number(row.block_index),
        block_time: row.block_time === null || row.block_time === undefined ? null : Number(row.block_time)
    };
}

function rankedTokens(db, ranked, tokens, valueName){
    const byId = new Map(tokens.map(row => [Number(row.tick_id), row]));
    const result = [];
    for(const item of ranked){
        const token = byId.get(Number(item.tick_id));
        if(!token) continue;
        const row = { rank: result.length + 1, ...tokenFields(db, token) };
        if(valueName === 'holders') row.holders = Number(item.n);
        if(valueName === 'dispenses') row.dispenses = Number(item.n);
        if(valueName === 'activity'){
            row.actions = item.actions;
            row.daily = item.daily;
        }
        result.push(row);
    }
    return result;
}

function newestTokens(db, tokenRows){
    return tokenRows.filter(row => row.board === 'new')
        .sort((a, b) => Number(b.action_index) - Number(a.action_index))
        .slice(0, BOARD_LIMIT)
        .map((row, index) => ({ rank: index + 1, ...tokenFields(db, row) }));
}

async function loadTokenStats(db, config){
    const readiness = await statsReadiness(db, config, ['token']);
    const ready = readiness.ready.token;
    const anchor = await tokenStatsAnchor(db, config);
    const fromTime = Math.max(0, anchor.time - WINDOW_SECONDS);

    let tokensTotal = null;
    let boards = { held: [], dispensed: [], supply: [] };
    if(ready){
        const counts = await readStatsCounts(db, config, {
            pairs: [{ scope: 'total', bucket: 'tokens' }]
        });
        tokensTotal = Number(counts.values.total && counts.values.total.tokens || 0);
        boards = compactBoards(await tokenStatsBoards(db, config));
    }

    const activity = compactActivity(await tokenStatsActivity(db, config, fromTime,
        anchor.windowFrom === null ? anchor.block + 1 : anchor.windowFrom));
    const ids = Array.from(new Set([].concat(
        boards.held.map(row => Number(row.tick_id)),
        boards.dispensed.map(row => Number(row.tick_id)),
        boards.supply.map(row => Number(row.tick_id)),
        activity.map(row => Number(row.tick_id))
    )));
    const tokenRows = await tokenStatsTokens(db, config, ids);
    const idRows = tokenRows.filter(row => row.board === 'ids');

    return {
        coin: String(config.coin),
        tip: { block: anchor.block, time: anchor.time },
        window: { days: 7, from_time: fromTime, to_time: anchor.time },
        tokens_total: ready ? tokensTotal : null,
        top_by_holders: ready ? rankedTokens(db, boards.held, idRows, 'holders') : null,
        newest: newestTokens(db, tokenRows),
        top_by_activity: rankedTokens(db, activity, idRows, 'activity'),
        top_by_dispenses: ready ? rankedTokens(db, boards.dispensed, idRows, 'dispenses') : null,
        top_by_supply: ready ? rankedTokens(db, boards.supply, idRows) : null,
        counting: readiness.counting
    };
}

class EntityTokenStatsReaders {
    // Token summary and leaderboards for one coin. Every persisted ranking reads
    // stats_token by index, and the only source-table range read is the seven-day
    // activity window. One shared promise collapses simultaneous cold requests.
    async getTokenStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_TOKEN_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._tokenStatsCache) this._tokenStatsCache = {};
        if(!this._tokenStatsLoads) this._tokenStatsLoads = {};
        const cached = this._tokenStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._tokenStatsLoads[coin];
        if(active && active.key === key)
            return active.promise;
        const promise = loadTokenStats(this, config).then(body => {
            this._tokenStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._tokenStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._tokenStatsLoads[coin] && this._tokenStatsLoads[coin].promise === promise)
                delete this._tokenStatsLoads[coin];
        }
    }
}

module.exports = EntityTokenStatsReaders.prototype;
