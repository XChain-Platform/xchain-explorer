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
 * XChain Explorer - dispenser landing statistics
 *
 * Provides one prototype part composed by src/db/readers/action_lists.js.
 *
 ********************************************************************/

'use strict';
const { statsReadiness } = require('../../stats_read_model.js');
const { readStatsCounts, readTopCounts } = require('../../stats_counts.js');
const DAY = 86400;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const BOARD_LIMIT = 5;
const STATUSES = ['open', 'cancelling', 'empty', 'max_dispenses_reached',
    'expired', 'cancelled', 'invalid', 'unknown'];
const ANCHOR_SQL = `SELECT (SELECT b.block_index FROM blocks b ORDER BY b.block_index DESC LIMIT 1) AS tip_block,
    (SELECT b.block_time FROM blocks b ORDER BY b.block_index DESC LIMIT 1) AS tip_time, (SELECT a.action_index FROM actions a ORDER BY a.action_index DESC LIMIT 1) AS tip_action,
    (SELECT MIN(a.action_index) FROM actions a WHERE a.block_index >= (SELECT b.block_index FROM blocks b WHERE b.block_time >= ? ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1)) AS week_action,
    (SELECT MIN(a.action_index) FROM actions a WHERE a.block_index >= (SELECT b.block_index FROM blocks b WHERE b.block_time >= ? ORDER BY b.block_time ASC, b.block_index ASC LIMIT 1)) AS day_action`;
const RANK_FIELDS = `s.dispenser_action_index, s.status, s.tries, s.valid, s.last_time, s.stock_num, s.lot_num`;
const RANKED_SQL = `SELECT * FROM (SELECT 'all' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.valid > 0 ORDER BY s.valid DESC, s.tries DESC, s.last_time DESC, s.dispenser_action_index DESC LIMIT 5) ranked_all
    UNION ALL SELECT * FROM (SELECT 'attempted' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.tries > 0 ORDER BY s.tries DESC, s.valid DESC, s.dispenser_action_index DESC LIMIT 1) ranked_attempted
    UNION ALL SELECT * FROM (SELECT 'stock' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.stock_num IS NOT NULL ORDER BY s.stock_num DESC, s.dispenser_action_index DESC LIMIT 1) ranked_stock
    UNION ALL SELECT * FROM (SELECT 'lot' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.lot_num IS NOT NULL ORDER BY s.lot_num ASC, s.dispenser_action_index DESC LIMIT 1) ranked_lot
    UNION ALL SELECT * FROM (SELECT 'new' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.status <> 'invalid' ORDER BY s.dispenser_action_index DESC LIMIT 5) ranked_new
    UNION ALL SELECT 'live' AS leg, ${RANK_FIELDS} FROM stats_dispenser s WHERE s.status IN ('open', 'cancelling')`;
const WINDOWS_SQL = `SELECT 'd' AS leg, p.dispenser_action_index, NULL AS action_index, COUNT(*) AS tries_7d, SUM(CASE WHEN ps.status='valid' THEN 1 ELSE 0 END) AS valid_7d,
    SUM(CASE WHEN p.action_index >= ? THEN 1 ELSE 0 END) AS tries_24h, SUM(CASE WHEN p.action_index >= ? AND ps.status='valid' THEN 1 ELSE 0 END) AS valid_24h, MAX(p.action_index) AS last_action
    FROM dispenses p LEFT JOIN index_statuses ps ON (ps.id=p.status_id) WHERE p.action_index >= ? GROUP BY p.dispenser_action_index UNION ALL
    SELECT 'n' AS leg, d.action_index AS dispenser_action_index, d.action_index, 0 AS tries_7d, 0 AS valid_7d, 0 AS tries_24h, 0 AS valid_24h, NULL AS last_action
    FROM dispensers d INNER JOIN index_statuses cs ON (cs.id=d.status_id) WHERE d.action_index >= ? AND cs.status='valid'`;

const ROW_FIELDS = `d.action_index, ia.address, gt.tick AS give_tick, gc.coin AS give_coin, d.give_amount, d.give_ownership, d.give_escrow, kt.tick AS get_tick,
    kc.coin AS get_coin, d.get_amount, f.code AS fiat, d.fiat_amount, cs.status AS create_status, ls.status AS current_status, d.expiration, b.block_time AS created_time`;
function mondayWeeksFrom(now){ return now - ((now - 345600) % WEEK) - (103 * WEEK); }
function number(value){ const parsed = Number(value || 0); return Number.isFinite(parsed) ? parsed : 0; }
function nullableNumber(value){ return value == null ? null : number(value); }
function indexCompare(left, right){ const a = BigInt(String(left || 0)), b = BigInt(String(right || 0));
    return a === b ? 0 : (a > b ? 1 : -1); }
async function readAnchor(db, config, now){
    const rows = await db.doQuery(config, ANCHOR_SQL, [now - WEEK, now - DAY]) || [];
    const row = rows[0] || {};
    const afterTip = number(row.tip_action) + 1;
    return { block: nullableNumber(row.tip_block), time: nullableNumber(row.tip_time),
        weekAction: row.week_action == null ? afterTip : number(row.week_action),
        dayAction: row.day_action == null ? afterTip : number(row.day_action) };
}
function countRequest(ready, weeksFrom){
    const request = { scopes: [], pairs: [], ranges: [] };
    if(ready.dispenser){
        request.scopes.push('dispenser_status');
        request.pairs.push({ scope: 'total', bucket: 'dispensers' });
    }
    if(ready.dispense_week){
        request.pairs.push({ scope: 'total', bucket: 'dispenses' });
        request.pairs.push({ scope: 'total', bucket: 'dispenses_valid' });
        request.ranges.push({ scope: 'dispense_week_tries', from: String(weeksFrom) });
        request.ranges.push({ scope: 'dispense_week_valid', from: String(weeksFrom) });
    }
    return request;
}
async function readCounts(db, config, ready, weeksFrom){ return readStatsCounts(db, config,
    countRequest(ready, weeksFrom)); }
async function readBuyer(db, config, ready){
    if(!ready.dispense_week) return null;
    const rows = await readTopCounts(db, config,
        { scope: 'dispense_buyer', limit: 1, ties: 'bucket' });
    return rows.length ? rows[0] : null;
}
async function readRanked(db, config, ready){ return ready.dispenser
    ? await db.doQuery(config, RANKED_SQL) || [] : []; }
async function readWindows(db, config, anchor){
    return await db.doQuery(config, WINDOWS_SQL, [anchor.dayAction, anchor.dayAction,
        anchor.weekAction, anchor.weekAction]) || [];
}
function rowSelect(ids, ready){
    const marks = ids.map(() => '?').join(',');
    const stats = ready.dispenser ?
        'LEFT JOIN stats_dispenser sd ON (sd.dispenser_action_index=d.action_index)' : '';
    const statFields = ready.dispenser ?
        ', sd.tries AS stats_tries, sd.valid AS stats_valid, sd.last_time AS stats_last_time' :
        ', NULL AS stats_tries, NULL AS stats_valid, NULL AS stats_last_time';
    const sql = `SELECT 'row' AS leg, ${ROW_FIELDS}${statFields}, NULL AS meta_value
        FROM dispensers d
        INNER JOIN actions a ON (a.action_index=d.action_index)
        INNER JOIN blocks b ON (b.block_index=a.block_index)
        LEFT JOIN index_statuses cs ON (cs.id=d.status_id)
        LEFT JOIN (SELECT dispenser_action_index, MAX(action_index) AS action_index FROM dispenser_statuses
            WHERE dispenser_action_index IN (${marks}) GROUP BY dispenser_action_index) latest
            ON (latest.dispenser_action_index=d.action_index)
        LEFT JOIN dispenser_statuses ds ON (ds.dispenser_action_index=latest.dispenser_action_index
            AND ds.action_index=latest.action_index)
        LEFT JOIN index_statuses ls ON (ls.id=ds.status_id)
        LEFT JOIN index_tickers gt ON (gt.id=d.give_tick_id)
        LEFT JOIN index_coins gc ON (gc.id=d.give_coin_id)
        LEFT JOIN index_tickers kt ON (kt.id=d.get_tick_id)
        LEFT JOIN index_coins kc ON (kc.id=d.get_coin_id)
        LEFT JOIN index_fiats f ON (f.id=d.fiat_id)
        LEFT JOIN index_addresses ia ON (ia.id=d.get_address_id)
        ${stats} WHERE d.action_index IN (${marks})`;
    return { sql, args: ids.concat(ids) };
}
const META_AMOUNTS = `NULL AS give_tick, NULL AS give_coin, NULL AS give_amount,
        NULL AS give_ownership, NULL AS give_escrow, NULL AS get_tick,
        NULL AS get_coin, NULL AS get_amount, NULL AS fiat, NULL AS fiat_amount,
        NULL AS create_status, NULL AS current_status, NULL AS expiration`;
function buyerSelect(buyer){
    if(!buyer) return null;
    return { sql: `SELECT 'buyer' AS leg, NULL AS action_index, ia.address, ${META_AMOUNTS},
        NULL AS created_time, NULL AS stats_tries, NULL AS stats_valid, NULL AS stats_last_time,
        ? AS meta_value FROM index_addresses ia WHERE ia.id=?`,
    args: [String(buyer.value), String(buyer.bucket)] };
}
function lastSelect(lastAction){
    if(lastAction === null) return null;
    return { sql: `SELECT 'last' AS leg, NULL AS action_index, NULL AS address, ${META_AMOUNTS},
        b.block_time AS created_time, NULL AS stats_tries, NULL AS stats_valid, NULL AS stats_last_time,
        NULL AS meta_value FROM actions a INNER JOIN blocks b ON (b.block_index=a.block_index)
        WHERE a.action_index=?`, args: [String(lastAction)] };
}
async function readRows(db, config, ids, buyer, lastAction, ready){
    const legs = [];
    if(ids.length) legs.push(rowSelect(ids, ready));
    const buyerLeg = buyerSelect(buyer);
    const lastLeg = lastSelect(lastAction);
    if(buyerLeg) legs.push(buyerLeg);
    if(lastLeg) legs.push(lastLeg);
    if(!legs.length) return [];
    const sql = legs.map(leg => leg.sql).join(' UNION ALL ');
    const args = legs.flatMap(leg => leg.args);
    return await db.doQuery(config, sql, args) || [];
}
function statusFor(row){ return String(row.create_status || '').toLowerCase() !== 'valid'
    ? 'invalid' : (row.current_status == null ? 'unknown' : String(row.current_status)); }
function windowMaps(rows){
    const dispenses = new Map();
    const creates = new Set();
    let lastAction = null;
    for(const row of rows){
        const id = String(row.dispenser_action_index);
        if(row.leg === 'n') creates.add(id);
        if(row.leg !== 'd') continue;
        dispenses.set(id, row);
        if(row.last_action != null && (lastAction == null || indexCompare(row.last_action, lastAction) > 0))
            lastAction = row.last_action;
    }
    return { dispenses, creates, lastAction };
}
function rankedMaps(rows){
    const legs = {};
    const byId = new Map();
    for(const row of rows){
        if(!legs[row.leg]) legs[row.leg] = [];
        legs[row.leg].push(row);
        byId.set(String(row.dispenser_action_index), row);
    }
    return { legs, byId };
}
function amount(db, value){ return db.amountString(value); }
function buildRow(db, raw, windows, ranked){
    const id = String(raw.action_index);
    const window = windows.dispenses.get(id) || {};
    const stats = ranked.byId.get(id) || {};
    const valid = raw.stats_valid == null ? stats.valid : raw.stats_valid;
    const tries = raw.stats_tries == null ? stats.tries : raw.stats_tries;
    const last = raw.stats_last_time == null ? stats.last_time : raw.stats_last_time;
    return { action_index: id, address: raw.address, give_tick: raw.give_tick,
        give_coin: raw.give_coin, give_amount: amount(db, raw.give_amount), give_ownership: Number(raw.give_ownership) === 1,
        give_escrow: amount(db, raw.give_escrow), escrow_remaining: '0', get_tick: raw.get_tick,
        get_coin: raw.get_coin, get_amount: amount(db, raw.get_amount), fiat: raw.fiat,
        fiat_amount: amount(db, raw.fiat_amount), status: statusFor(raw), expiration: nullableNumber(raw.expiration),
        created_time: nullableNumber(raw.created_time), valid: number(valid), tries: number(tries),
        valid_24h: number(window.valid_24h), valid_7d: number(window.valid_7d), last_dispense_time: nullableNumber(last) };
}
function collectRows(db, rawRows, windows, ranked){
    const rows = new Map();
    let buyer = null, lastTime = null;
    for(const raw of rawRows){
        if(raw.leg === 'row') rows.set(String(raw.action_index), buildRow(db, raw, windows, ranked));
        if(raw.leg === 'buyer') buyer = { address: raw.address, valid_dispenses: number(raw.meta_value) };
        if(raw.leg === 'last') lastTime = nullableNumber(raw.created_time);
    }
    return { rows, buyer, lastTime };
}
async function applyExpirations(db, config, rows, liveIds, ready){
    if(!ready) return;
    const ids = liveIds.length ? liveIds : [null];
    const marks = ids.map(() => '?').join(',');
    const sql = `SELECT m.dispenser_action_index, m.expiration FROM dispenser_edits m
        INNER JOIN index_statuses s ON (s.id=m.status_id) WHERE m.dispenser_action_index IN (${marks})
        AND m.expiration IS NOT NULL AND s.status='valid' ORDER BY m.action_index ASC`;
    const edits = await db.doQuery(config, sql, ids) || [];
    for(const edit of edits){
        const row = rows.get(String(edit.dispenser_action_index));
        if(row) row.expiration = nullableNumber(edit.expiration);
    }
}
async function applyEscrow(db, config, rows, liveIds){
    if(!liveIds.length) return;
    const escrow = await db.getDispenserEscrowBatch(config, liveIds);
    for(const id of liveIds){
        const row = rows.get(String(id));
        const value = escrow[String(id)];
        if(row) row.escrow_remaining = value ? amount(db, value.escrow_remaining) : null;
    }
}
function idsForRows(ranked, windows){
    const ids = new Set(windows.creates);
    for(const id of windows.dispenses.keys()) ids.add(id);
    for(const row of ranked.byId.values()) ids.add(String(row.dispenser_action_index));
    return Array.from(ids).sort(indexCompare);
}
function rowsForLeg(legs, name, rows){
    const out = [];
    for(const item of legs[name] || []){
        const row = rows.get(String(item.dispenser_action_index));
        if(row && !out.includes(row)) out.push(row);
    }
    return out;
}
function trendSort(field){
    return (a, b) => b[field] - a[field] || b.tries - a.tries ||
        number(b.last_dispense_time) - number(a.last_dispense_time) || -indexCompare(a.action_index, b.action_index);
}
function newest(rows){
    return rows.slice().sort((a, b) => number(b.created_time) - number(a.created_time) ||
        -indexCompare(a.action_index, b.action_index)).slice(0, BOARD_LIMIT);
}
function trending(rows, field){ return rows.filter(row => row[field] > 0)
    .sort(trendSort(field)).slice(0, BOARD_LIMIT); }
function positive(db, value){ return value != null && db.util.bcnum(value).gt(db.util.bcnum(0)); }
function soldOutSort(db, a, b){
    const left = db.util.bcnum(a.escrow_remaining).times(db.util.bcnum(b.give_escrow));
    const right = db.util.bcnum(b.escrow_remaining).times(db.util.bcnum(a.give_escrow));
    const ratio = left.cmp(right);
    return ratio || db.util.bcnum(a.escrow_remaining).cmp(db.util.bcnum(b.escrow_remaining));
}
function buildRunway(rows, now){
    const expiring = rows.filter(row => row.status === 'open' && row.expiration != null &&
        row.expiration >= now && row.expiration < now + MONTH);
    const counts = new Map();
    for(const row of expiring){
        const day = row.expiration - (row.expiration % DAY);
        counts.set(day, (counts.get(day) || 0) + 1);
    }
    return { within_7d: expiring.filter(row => row.expiration < now + WEEK).length,
        next_30d: expiring.length,
        days: Array.from(counts, ([t, count]) => ({ t, count })).sort((a, b) => a.t - b.t) };
}
function buildLeaderboards(db, rows, ranked, now, ready){
    const values = Array.from(rows.values());
    const valid = values.filter(row => row.status !== 'invalid');
    const allTrend = rowsForLeg(ranked.legs, 'all', rows).sort(trendSort('valid')).slice(0, BOARD_LIMIT);
    const allNew = rowsForLeg(ranked.legs, 'new', rows);
    const open = values.filter(row => row.status === 'open');
    return {
        trending: { '24h': trending(values, 'valid_24h'), '7d': trending(values, 'valid_7d'), all: ready.dispenser ? allTrend : null },
        new: { '24h': newest(valid.filter(row => row.created_time >= now - DAY)),
            '7d': newest(valid.filter(row => row.created_time >= now - WEEK)), all: ready.dispenser ? newest(allNew) : null },
        expiring_soon: ready.dispenser ? open.filter(row => row.expiration != null && row.expiration >= now)
            .sort((a, b) => a.expiration - b.expiration).slice(0, BOARD_LIMIT) : null,
        nearly_sold_out: ready.dispenser ? open.filter(row => !row.give_ownership &&
            positive(db, row.give_escrow) && positive(db, row.escrow_remaining))
            .sort((a, b) => soldOutSort(db, a, b)).slice(0, BOARD_LIMIT) : null
    };
}
function statusCounts(values){ const counts = {};
    for(const status of STATUSES) counts[status] = number(values[status]); return counts; }
function buildDispensers(rows, counts, now, ready){
    const values = Array.from(rows.values()).filter(row => row.status !== 'invalid');
    return { total: ready.dispenser ? number(counts.total && counts.total.dispensers) : null,
        new_24h: values.filter(row => row.created_time >= now - DAY).length, new_7d: values.filter(row => row.created_time >= now - WEEK).length,
        by_status: ready.dispenser ? statusCounts(counts.dispenser_status || {}) : null };
}
function weeklyCounts(counts, weeksFrom){
    const tries = counts.dispense_week_tries || {}, valid = counts.dispense_week_valid || {};
    const buckets = new Set(Object.keys(tries).concat(Object.keys(valid)));
    return Array.from(buckets).map(t => { const total = number(tries[t]); const good = number(valid[t]);
        return { t: number(t), valid: good, failed: total - good };
    }).filter(row => row.t >= weeksFrom).sort((a, b) => a.t - b.t);
}
function buildDispenses(windows, counts, lastTime, weeksFrom, ready){
    const rows = Array.from(windows.dispenses.values());
    const total = number(counts.total && counts.total.dispenses), valid = number(counts.total && counts.total.dispenses_valid);
    return { total: ready.dispense_week ? total : null, valid: ready.dispense_week ? valid : null,
        failed: ready.dispense_week ? total - valid : null,
        total_24h: rows.reduce((sum, row) => sum + number(row.tries_24h), 0),
        valid_24h: rows.reduce((sum, row) => sum + number(row.valid_24h), 0),
        total_7d: rows.reduce((sum, row) => sum + number(row.tries_7d), 0),
        valid_7d: rows.reduce((sum, row) => sum + number(row.valid_7d), 0),
        last_time: lastTime, weeks_from: weeksFrom,
        weekly: ready.dispense_week ? weeklyCounts(counts, weeksFrom) : null };
}
function qualifiesLot(db, row, nativeCoin){
    return row && !row.give_ownership && row.fiat == null && row.get_tick == null && nativeCoin != null &&
        row.get_coin != null && String(row.get_coin).toLowerCase() === String(nativeCoin).toLowerCase() &&
        positive(db, row.get_amount);
}
function firstLeg(ranked, rows, leg){
    const item = (ranked.legs[leg] || [])[0];
    return item ? rows.get(String(item.dispenser_action_index)) || null : null;
}
function buildRecords(db, rows, ranked, buyer, nativeCoin, ready){
    const stock = firstLeg(ranked, rows, 'stock'), lot = firstLeg(ranked, rows, 'lot');
    return { biggest_stock: ready.dispenser ? stock : null,
        cheapest_lot: ready.dispenser && qualifiesLot(db, lot, nativeCoin) ? lot : null,
        most_attempted: ready.dispenser ? firstLeg(ranked, rows, 'attempted') : null,
        top_buyer: ready.dispense_week ? buyer : null };
}
function latestKnownTime(lastTime, ranked){
    if(lastTime != null) return lastTime;
    let latest = null;
    for(const row of ranked.byId.values()){
        const value = nullableNumber(row.last_time);
        if(value != null && (latest == null || value > latest)) latest = value;
    }
    return latest;
}
function bodyParts(db, state){
    const { config, now, ready, counting, counts, windows, ranked, rows, buyer } = state;
    const lastTime = latestKnownTime(state.lastTime, ranked), runway = ready.dispenser ? buildRunway(Array.from(rows.values()), now) : null;
    return { coin: String(config.coin), now,
        dispensers: buildDispensers(rows, counts.values, now, ready),
        dispenses: buildDispenses(windows, counts.values, lastTime, state.weeksFrom, ready),
        runway,
        leaderboard: buildLeaderboards(db, rows, ranked, now, ready),
        records: buildRecords(db, rows, ranked, buyer, state.nativeCoin, ready), counting };
}
async function nativeCoin(db, coin){
    try {
        const parsed = await db.parseCoinCode(coin);
        return parsed && parsed.coin != null ? parsed.coin : null;
    } catch(e){ return null; }
}
async function loadDispenserStats(db, config){
    const now = Math.floor(Date.now() / 1000);
    const readiness = await statsReadiness(db, config, ['dispenser', 'dispense_week']);
    const native = await nativeCoin(db, config.coin), anchor = await readAnchor(db, config, now);
    const weeksFrom = mondayWeeksFrom(now), counts = await readCounts(db, config, readiness.ready, weeksFrom);
    const empty = anchor.block === null;
    let buyerRow = null, rankedRows = [], windowRows = [], rawRows = [];
    if(!empty){
        buyerRow = await readBuyer(db, config, readiness.ready);
        rankedRows = await readRanked(db, config, readiness.ready);
        windowRows = await readWindows(db, config, anchor);
    }
    const windows = windowMaps(windowRows), ranked = rankedMaps(rankedRows);
    if(!empty) rawRows = await readRows(db, config, idsForRows(ranked, windows), buyerRow,
        windows.lastAction, readiness.ready);
    const collected = collectRows(db, rawRows, windows, ranked);
    const liveIds = readiness.ready.dispenser ? Array.from(collected.rows.values()).filter(row =>
        row.status === 'open' || row.status === 'cancelling').map(row => row.action_index) : [];
    if(!empty) await applyExpirations(db, config, collected.rows, liveIds,
        readiness.ready.dispenser);
    await applyEscrow(db, config, collected.rows, liveIds);
    return bodyParts(db, { config, now, ready: readiness.ready, counting: readiness.counting,
        nativeCoin: native, weeksFrom, counts, windows, ranked, rows: collected.rows,
        buyer: collected.buyer, lastTime: collected.lastTime });
}
class DispenserStatsReaders {
    // Rankings read stats_dispenser and stats_counts by index. The only source-table
    // reads are the seven-day windows and bounded IN lists. One shared promise
    // collapses simultaneous cold requests for a coin.
    async getDispenserStats(config){
        const coin = config.coin, ttl = parseInt(this.configInfo.env.EXPLORER_DISPENSER_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._dispenserStatsCache) this._dispenserStatsCache = {};
        if(!this._dispenserStatsLoads) this._dispenserStatsLoads = {};
        const cached = this._dispenserStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._dispenserStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadDispenserStats(this, config).then(body => {
            this._dispenserStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._dispenserStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._dispenserStatsLoads[coin] && this._dispenserStatsLoads[coin].promise === promise)
                delete this._dispenserStatsLoads[coin];
        }
    }
}

module.exports = DispenserStatsReaders.prototype;
