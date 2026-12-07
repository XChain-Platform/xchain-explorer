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
 * XChain Explorer - price summary reader
 *
 * One part of src/db/readers/staking_governance.js. Authored as a class
 * body whose prototype is exported, like every other reader part.
 *
 ********************************************************************/

'use strict';

const BATCHES_SQL = `SELECT c.batches, n.batch_first_round, n.batch_last_round, n.block_index, n.block_time
    FROM (SELECT COUNT(*) AS batches FROM prices p
        WHERE p.version=0 AND p.validation_status='valid' AND p.batch_first_round IS NOT NULL) c
    LEFT JOIN (SELECT m.batch_first_round, m.batch_last_round, a.block_index, b.block_time
        FROM prices m
        INNER JOIN actions a ON (a.action_index=m.action_index)
        INNER JOIN blocks b ON (b.block_index=a.block_index)
        WHERE m.version=0 AND m.validation_status='valid' AND m.batch_first_round IS NOT NULL
        ORDER BY m.action_index DESC LIMIT 1) n ON (1=1)`;

function feedsSql(table){
    return `SELECT m.id, m.source_address, m.source_chain, m.coin, m.tick, m.fiat,
            m.value, m.block_time, m.effective_at, g.updates
        FROM (SELECT MAX(o.id) AS last_id, COUNT(*) AS updates
            FROM ${table} o GROUP BY o.source_address, o.coin, o.tick, o.fiat) g
        INNER JOIN ${table} m ON (m.id=g.last_id)
        ORDER BY m.id DESC LIMIT 12`;
}

function totalsSql(table){
    return `SELECT COUNT(*) AS updates,
            COUNT(DISTINCT o.source_address, o.coin, o.tick, o.fiat) AS feeds,
            COUNT(DISTINCT o.source_address) AS publishers
        FROM ${table} o`;
}

function batchesBody(row){
    const total = Number(row && row.batches || 0);
    if(!total) return { total: 0, newest: null };
    return {
        total,
        newest: {
            first_round: Number(row.batch_first_round),
            last_round: Number(row.batch_last_round),
            block: Number(row.block_index),
            time: Number(row.block_time)
        }
    };
}

function feedBody(db, row){
    return {
        tick: String(row.tick),
        fiat: String(row.fiat),
        coin: String(row.coin),
        source_chain: String(row.source_chain),
        source_address: String(row.source_address),
        value: String(db.util.plainDecimal(row.value)),
        updates: Number(row.updates),
        block_time: Number(row.block_time),
        effective_at: Number(row.effective_at)
    };
}

function unavailableBody(config, batches){
    return {
        coin: String(config.coin),
        batches,
        oracle_available: false,
        feeds_total: null,
        publishers: null,
        updates: null,
        feeds: null
    };
}

async function loadPriceStats(db, config){
    const batchRows = await db.doQuery(config, BATCHES_SQL, []) || [];
    const batches = batchesBody(batchRows[0]);
    let source;
    try {
        source = db.oracleMirrorSource(config, 'oracle_prices');
    } catch(e){
        return unavailableBody(config, batches);
    }
    const rows = await db.doQuery(config, feedsSql(source.table), []) || [];
    const totalRows = await db.doQuery(config, totalsSql(source.table), []) || [];
    const totals = totalRows[0] || {};
    return {
        coin: String(config.coin),
        batches,
        oracle_available: true,
        feeds_total: Number(totals.feeds || 0),
        publishers: Number(totals.publishers || 0),
        updates: Number(totals.updates || 0),
        feeds: rows.map(row => feedBody(db, row))
    };
}

class PriceStatsReaders {
    // Statement 1 counts every valid batch row of this chain, one per hour of rounds.
    // Statements 2 and 3 read the whole idx_oracle_tick index, one entry per user PRICE update.
    // The body is cached per coin, and simultaneous cold calls share one load.
    async getPriceStats(config){
        const coin = config.coin;
        const ttl = parseInt(this.configInfo.env.EXPLORER_PRICE_STATS_CACHE_MS, 10) || 60000;
        const key = [coin, this._reorgGen[coin] || 0].join('|');
        if(!this._priceStatsCache) this._priceStatsCache = {};
        if(!this._priceStatsLoads) this._priceStatsLoads = {};
        const cached = this._priceStatsCache[coin];
        if(cached && cached.key === key && Date.now() - cached.at < ttl)
            return [cached.body];
        const active = this._priceStatsLoads[coin];
        if(active && active.key === key) return active.promise;
        const promise = loadPriceStats(this, config).then(body => {
            this._priceStatsCache[coin] = { key, at: Date.now(), body };
            return [body];
        });
        this._priceStatsLoads[coin] = { key, promise };
        try {
            return await promise;
        } finally {
            if(this._priceStatsLoads[coin] && this._priceStatsLoads[coin].promise === promise)
                delete this._priceStatsLoads[coin];
        }
    }
}

module.exports = PriceStatsReaders.prototype;
