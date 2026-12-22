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
 * XChain Explorer - confirmed transactions awaiting indexer admission
 *
 ********************************************************************/

'use strict';

const { deriveIndexerStatus } = require('../status_indexer_health.js');

async function readIndexedTransaction(db, config, hash){
    const query = `SELECT it.hash AS tx_hash, t.block_index, b.block_time,
                          ia.address AS source,
                          UPPER(SUBSTRING_INDEX(t.data, '|', 1)) AS action,
                          t.data
                   FROM transactions t
                   INNER JOIN index_transactions it ON (it.id=t.tx_hash_id)
                   LEFT JOIN index_addresses ia ON (ia.id=t.source_id)
                   LEFT JOIN blocks b ON (b.block_index=t.block_index)
                   WHERE it.hash=?
                   LIMIT 1`;
    const rows = await db.doQuery(config, query, [hash]);
    if(!rows || !rows.length) return null;
    const row = rows[0];
    return {
        tx_hash: row.tx_hash, block_index: row.block_index == null ? null : Number(row.block_index),
        block_time: row.block_time == null ? null : Number(row.block_time),
        source: row.source || null, action: row.action || null, data: row.data == null ? null : row.data
    };
}

function compactIds(rows, db){
    const ids = [];
    for(const row of rows){
        const pending = db.pendingLegs(row);
        for(const leg of pending.credits){
            const match = /^\^(0|[1-9]\d*)$/.exec(String(leg.address));
            if(match) ids.push(match[1]);
        }
    }
    return ids;
}

async function attachPending(db, config, rows){
    const addressMap = await db.getDecoderAddressesByIds(config, compactIds(rows, db));
    return rows.map(row => {
        const pending = db.pendingLegs(row);
        for(const kind of ['credits', 'debits']){
            pending[kind] = pending[kind].map(leg => {
                const match = /^\^(0|[1-9]\d*)$/.exec(String(leg.address));
                return match && addressMap.has(match[1])
                    ? Object.assign({}, leg, { address: addressMap.get(match[1]) }) : leg;
            });
        }
        return Object.assign({}, row, { pending });
    });
}

async function indexerSummary(db, config, reading){
    const lastBlock = reading ? reading.last_block : null;
    const decoderTip = reading ? reading.decoder_tip : null;
    let status = { state: null, wait_clears_at: null };
    if(reading){
        const coinConfigs = await db.configInfo.getConfig();
        status = await deriveIndexerStatus(db, config, lastBlock, decoderTip, coinConfigs);
    }
    return {
        last_block: lastBlock, decoder_tip: decoderTip,
        state: status.state, wait_clears_at: status.wait_clears_at
    };
}

function emptyPending(){ return { credits: [], debits: [] }; }

function txStateBody(hash, state, row, indexer, pending){
    return {
        tx_hash: hash, state,
        block_index: row && row.block_index != null ? Number(row.block_index) : null,
        block_time: row && row.block_time != null ? Number(row.block_time) : null,
        source: row && row.source || null,
        action: row && row.action || null,
        data: row && row.data != null ? row.data : null,
        first_seen: row && row.first_seen != null ? Number(row.first_seen) : null,
        pending: pending || emptyPending(), indexer
    };
}

function pendingRow(row){
    return {
        tx_hash: row.tx_hash, block_index: Number(row.block_index),
        block_time: row.block_time == null ? null : Number(row.block_time),
        source: row.source || null, action: row.action || null,
        data: row.data, pending: row.pending
    };
}

function addressTotals(db, rows, address){
    const totals = new Map();
    for(const row of rows){
        for(const [kind, field] of [['credits', 'credit'], ['debits', 'debit']]){
            for(const leg of row.pending[kind]){
                if(leg.address !== address) continue;
                const item = totals.get(leg.tick) || { tick: leg.tick, credit: '0', debit: '0' };
                item[field] = db.util.bcadd(item[field], leg.amount, 64).toFixed();
                totals.set(leg.tick, item);
            }
        }
    }
    return [...totals.values()].sort((a, b) => a.tick.localeCompare(b.tick));
}

class ConfirmedPendingReaders {
    async getTxState(config){
        const hash = config.data.search;
        const indexed = await readIndexedTransaction(this, config, hash);
        const reading = await this.getDecoderConfirmedPending(config);
        const indexer = await indexerSummary(this, config, reading);
        if(indexed) return [txStateBody(hash, 'indexed', indexed, indexer)];

        const confirmed = reading && reading.rows.find(row => String(row.tx_hash).toLowerCase() === hash);
        if(confirmed){
            const [row] = await attachPending(this, config, [confirmed]);
            return [txStateBody(hash, 'confirmed_indexing', row, indexer, row.pending)];
        }

        const feed = await this.getDecoderMempoolFeed(config, 500);
        const raw = feed && feed.rows.find(row => String(row.tx_hash || '').toLowerCase() === hash);
        const decoded = raw ? this.decodeMempoolRow(raw) : null;
        if(decoded){
            const [row] = await attachPending(this, config, [decoded]);
            return [txStateBody(hash, 'unconfirmed', row, indexer, row.pending)];
        }
        return [txStateBody(hash, 'unknown', null, indexer)];
    }

    async getPending(config){
        const reading = await this.getDecoderConfirmedPending(config);
        const indexer = await indexerSummary(this, config, reading);
        let rows = reading ? reading.rows : [];
        let address = null, addressId = null;
        if(config.data.type === 'address'){
            address = String(config.data.search);
            try { addressId = await this.getExactAddressId(config, address); } catch(_){ addressId = null; }
        }
        rows = await attachPending(this, config, rows);
        if(address !== null){
            rows = rows.filter(row => this.mempoolRowMatchesAddress(row, address, addressId) ||
                row.pending.credits.some(leg => leg.address === address));
        }
        const body = { data: rows.map(pendingRow), total: rows.length, indexer };
        if(address !== null) body.totals = addressTotals(this, rows, address);
        return [body];
    }
}

module.exports = ConfirmedPendingReaders.prototype;
