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
const { chainIndex } = require('../../../../lib/chain_index.js');
const { readNetworkTxState, goneFromMempool, passedByIndexer, unseenState } = require('./network_state.js');

const PENDING_PAGE_SIZE = 50;
const PAYLOAD_PREVIEW_LENGTH = 512;

function payloadPreview(data){
    if(data == null) return null;
    const value = String(data);
    const preview = value.slice(0, PAYLOAD_PREVIEW_LENGTH);
    if(preview.length === value.length) return preview;
    const candidate = preview.slice(0, PAYLOAD_PREVIEW_LENGTH - 3);
    const boundary = candidate.lastIndexOf('|');
    return `${boundary > 0 ? candidate.slice(0, boundary + 1) : candidate}...`;
}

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
        tx_hash: row.tx_hash, block_index: chainIndex(row.block_index),
        block_time: chainIndex(row.block_time),
        source: row.source || null, action: row.action || null, data: row.data == null ? null : row.data
    };
}

function compactId(leg){
    const match = /^\^(0|[1-9]\d*)$/.exec(String(leg && leg.address));
    return match ? match[1] : null;
}

function pageLegs(config, pending){
    const view = config.data.query && config.data.query.view;
    if(view !== 'summary' && view !== 'rows')
        return [...pending.credits, ...pending.debits];
    const { offset, limit } = pageWindow(config);
    if(view === 'summary') return pending.credits.slice(0, limit);
    const section = config.data.query.section === 'debits' ? 'debits' : 'credits';
    return pending[section].slice(offset, offset + limit);
}

async function attachPending(db, config, rows, selectLegs = pageLegs){
    const parsed = rows.map(row => ({ row, pending: db.pendingLegsCached(config, row) }));
    const ids = parsed.flatMap(({ row, pending }) => selectLegs(config, pending, row))
        .map(compactId).filter(id => id !== null);
    const addressMap = await db.getDecoderAddressesByIds(config, ids);
    return parsed.map(({ row, pending }) => {
        for(const kind of ['credits', 'debits']){
            pending[kind] = pending[kind].map(leg => {
                const id = compactId(leg);
                return id !== null && addressMap.has(id)
                    ? Object.assign({}, leg, { address: addressMap.get(id) }) : leg;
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
        last_block: chainIndex(lastBlock), decoder_tip: chainIndex(decoderTip),
        state: status.state, wait_clears_at: status.wait_clears_at
    };
}

function emptyPending(){ return { credits: [], debits: [] }; }

function seenPending(db, coin){
    db._pendingTransactionSeen = db._pendingTransactionSeen || new Map();
    const key = String(coin);
    if(!db._pendingTransactionSeen.has(key)) db._pendingTransactionSeen.set(key, new Map());
    return db._pendingTransactionSeen.get(key);
}

function rememberPending(db, config, hash, row){
    const seen = seenPending(db, config.coin);
    seen.delete(hash);
    seen.set(hash, row);
    while(seen.size > 5000) seen.delete(seen.keys().next().value);
}

function txStateBody(hash, state, row, indexer, pending){
    return {
        tx_hash: hash, state,
        block_index: chainIndex(row && row.block_index),
        block_time: chainIndex(row && row.block_time),
        source: row && row.source || null,
        action: row && row.action || null,
        data: row && row.data != null ? row.data : null,
        first_seen: row && row.first_seen != null ? Number(row.first_seen) : null,
        confirmations: row && row.confirmations != null ? Number(row.confirmations) : null,
        pending: pending || emptyPending(), indexer
    };
}

function pageWindow(config){
    const sql = config.data && config.data.sql || {};
    const limit = Number(sql.limit);
    const offset = Number(sql.apiOffset);
    return {
        limit: Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 200) : PENDING_PAGE_SIZE,
        offset: Number.isSafeInteger(offset) && offset > 0 ? offset : 0
    };
}

function legTotals(db, pending){
    const totals = { credits: new Map(), debits: new Map() };
    for(const kind of ['credits', 'debits']){
        for(const leg of pending[kind] || []){
            const tick = String(leg.tick);
            const amount = totals[kind].get(tick) || '0';
            totals[kind].set(tick, db.util.bcadd(amount, leg.amount, 64).toFixed());
        }
    }
    return Object.fromEntries(Object.entries(totals).map(([kind, values]) => [kind,
        [...values].sort(([left], [right]) => left.localeCompare(right))
            .map(([tick, amount]) => ({ tick, amount }))
    ]));
}

function compactTxState(db, config, body){
    const pending = body.pending || emptyPending();
    const counts = {
        credits: (pending.credits || []).length,
        debits: (pending.debits || []).length
    };
    if(config.data.query && config.data.query.view === 'rows'){
        const section = config.data.query.section === 'debits' ? 'debits' : 'credits';
        const { offset, limit } = pageWindow(config);
        return {
            compact: true,
            data: (pending[section] || []).slice(offset, offset + limit),
            total: counts[section]
        };
    }
    if(!config.data.query || config.data.query.view !== 'summary') return body;
    const { limit } = pageWindow(config);
    const data = body.data == null ? null : String(body.data);
    const totals = legTotals(db, pending);
    const { data: _data, pending: _pending, ...metadata } = body;
    const compact = {
        ...metadata,
        compact: true,
        data_preview: payloadPreview(data),
        data_length: data == null ? 0 : data.length,
        pending: { credits: (pending.credits || []).slice(0, limit), debits: [] },
        pending_counts: counts,
        pending_totals: totals
    };
    if(counts.credits > 0 && totals.credits.length === 1){
        compact.recipient_count = counts.credits;
        compact.recipient_total = totals.credits[0].amount;
        compact.recipient_tick = totals.credits[0].tick;
        if(counts.credits === 1) compact.recipient_address = pending.credits[0].address;
    }
    return compact;
}

function pendingRow(row){
    return {
        tx_hash: row.tx_hash, block_index: chainIndex(row.block_index),
        block_time: chainIndex(row.block_time),
        source: row.source || null, action: row.action || null,
        data: row.data, pending: row.pending
    };
}

function compactPendingRow(row){
    return Object.assign(pendingRow(row), {
        first_seen: row.first_seen == null ? null : Number(row.first_seen),
        action_index: null,
        state: row.block_index == null ? 'unconfirmed' : 'confirmed_indexing'
    });
}

function legMatchesAddress(leg, address, addressId){
    if(leg.address === address) return true;
    const id = compactId(leg);
    return id !== null && addressId !== null && id === String(addressId);
}

function addressTotals(db, rows, address, addressId){
    const totals = new Map();
    for(const row of rows){
        for(const [kind, field] of [['credits', 'credit'], ['debits', 'debit']]){
            for(const leg of row.pending[kind]){
                if(!legMatchesAddress(leg, address, addressId)) continue;
                const item = totals.get(leg.tick) || { tick: leg.tick, credit: '0', debit: '0' };
                item[field] = db.util.bcadd(item[field], leg.amount, 64).toFixed();
                totals.set(leg.tick, item);
            }
        }
    }
    return [...totals.values()].sort((a, b) => a.tick.localeCompare(b.tick));
}

function addressEffects(row, address, addressId){
    return {
        credits: row.pending.credits.filter(leg =>
            legMatchesAddress(leg, address, addressId)),
        debits: row.pending.debits.filter(leg =>
            legMatchesAddress(leg, address, addressId))
    };
}

function addressRowMatchesSection(row, effects, address, section){
    if(section === 'credits') return effects.credits.length > 0;
    if(section === 'debits') return effects.debits.length > 0;
    if(section === 'sends') return String(row.action).toUpperCase() === 'SEND'
        && (row.source === address || effects.credits.length > 0);
    return true;
}

// Choose the legs of one row that an address page shows.
function addressPageLegsFor(address, addressId){
    return (pageConfig, pending, row) => {
        const view = pageConfig.data.query && pageConfig.data.query.view;
        if(view === 'summary') return [];
        const credits = row.source === address
            ? pending.credits
            : pending.credits.filter(leg => legMatchesAddress(leg, address, addressId));
        const debits = pending.debits.filter(leg =>
            legMatchesAddress(leg, address, addressId));
        if(view !== 'rows') return [...credits, ...debits];
        const { limit, offset } = pageWindow(pageConfig);
        return [
            ...credits.slice(offset, offset + limit),
            ...debits.slice(offset, offset + limit)
        ];
    };
}

// Add the mempool rows of an address that the confirmed window does not hold.
async function appendUnconfirmed(db, config, rows, address, addressId){
    const confirmedHashes = new Set(rows.map(row => String(row.tx_hash).toLowerCase()));
    const feed = await db.getDecoderMempoolFeed(config, 500);
    const unconfirmed = (feed && feed.rows || [])
        .map(row => db.decodeMempoolRowCached(config, row))
        .filter(row => row && !confirmedHashes.has(String(row.tx_hash).toLowerCase()))
        .filter(row => db.mempoolRowMatchesAddress(row, address, addressId, config));
    return [...rows, ...unconfirmed].slice(0, 500);
}

// Shape the pending answer for the full, summary and rows views.
function pendingListBody(db, config, rows, { address, addressId, indexer }){
    const summaryOnly = address !== null && config.data.query
        && config.data.query.view === 'summary';
    const compact = config.data.query && config.data.query.view === 'summary';
    const addressRows = address !== null && config.data.query
        && config.data.query.view === 'rows';
    const section = addressRows ? config.data.query.section : null;
    const sectionRows = addressRows ? rows.filter(row => addressRowMatchesSection(
        row,
        addressEffects(row, address, addressId),
        address,
        section
    )) : rows;
    const { limit, offset } = pageWindow(config);
    const returnedRows = addressRows
        ? sectionRows.slice(offset, offset + limit)
        : sectionRows;
    const body = {
        data: summaryOnly ? [] : returnedRows.map(row => {
            if(!compact && !addressRows) return pendingRow(row);
            const listRow = db.pendingListRow(compactPendingRow(row), config);
            if(address === null) return listRow;
            const effects = addressEffects(row, address, addressId);
            const sendCredits = row.source === address ? row.pending.credits : effects.credits;
            const shownCredits = section === 'credits' ? effects.credits : sendCredits;
            return Object.assign(listRow, {
                pending: {
                    credits: shownCredits.slice(0, limit),
                    debits: effects.debits.slice(0, limit)
                },
                pending_counts: {
                    credits: shownCredits.length,
                    debits: effects.debits.length
                },
                pending_totals: legTotals(db, effects)
            });
        }),
        total: sectionRows.length,
        indexer
    };
    if(address !== null) body.totals = addressTotals(db, rows, address, addressId);
    return body;
}

class ConfirmedPendingReaders {
    async getPendingIndexerSummary(config, reading){
        const value = reading === undefined
            ? await this.getDecoderConfirmedPending(config)
            : reading;
        return indexerSummary(this, config, value);
    }

    async getTxState(config){
        const hash = config.data.search;
        const indexed = await readIndexedTransaction(this, config, hash);
        const reading = await this.getDecoderConfirmedPending(config);
        const indexer = await this.getPendingIndexerSummary(config, reading);
        const seen = seenPending(this, config.coin);
        if(indexed){
            seen.delete(hash);
            return [compactTxState(this, config, txStateBody(hash, 'indexed', indexed, indexer))];
        }

        let confirmed = reading && reading.rows.find(row => String(row.tx_hash).toLowerCase() === hash);
        let unread = false;
        if(!confirmed && reading && reading.saturated){
            try { confirmed = await this.getDecoderConfirmedTransaction(config, hash); }
            catch(_){ confirmed = null; unread = true; }
        }
        if(confirmed){
            const [row] = await attachPending(this, config, [confirmed]);
            seen.delete(hash);
            return [compactTxState(this, config,
                txStateBody(hash, 'confirmed_indexing', row, indexer, row.pending))];
        }

        const raw = await this.getDecoderMempoolTransaction(config, hash);
        const incomplete = raw && raw.lookup_incomplete === true;
        const decoded = raw && !incomplete ? this.decodeMempoolRowCached(config, raw) : null;
        if(decoded){
            const [row] = await attachPending(this, config, [decoded]);
            rememberPending(this, config, hash, row);
            return [compactTxState(this, config,
                txStateBody(hash, 'unconfirmed', row, indexer, row.pending))];
        }
        const network = await readNetworkTxState(this, config, hash, indexer && indexer.decoder_tip);
        if(seen.has(hash) && !passedByIndexer(indexer, network)){
            const gone = goneFromMempool(seen.get(hash), network);
            return [compactTxState(this, config, txStateBody(hash, gone.state, gone.row, indexer, gone.row.pending))];
        }
        const state = unseenState(network, incomplete || (reading && reading.saturated), unread);
        return [compactTxState(this, config, txStateBody(hash, state, state === 'unavailable' ? null : network, indexer))];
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
        if(address !== null){
            rows = await appendUnconfirmed(this, config, rows, address, addressId);
        }
        rows = await attachPending(this, config, rows,
            address === null ? pageLegs : addressPageLegsFor(address, addressId));
        if(address !== null){
            rows = rows.filter(row => this.mempoolRowMatchesAddress(row, address, addressId, config) ||
                row.pending.credits.some(leg => legMatchesAddress(leg, address, addressId)));
        }
        return [pendingListBody(this, config, rows, { address, addressId, indexer })];
    }
}

module.exports = ConfirmedPendingReaders.prototype;
