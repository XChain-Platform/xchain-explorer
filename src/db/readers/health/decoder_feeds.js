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
 * XChain Explorer - decoder mempool and confirmed-pending feeds
 *
 * One part of src/db/readers/health.js (the entry composes it through
 * composeReaderParts). It owns cached decoder feed snapshots and the pending
 * transaction helpers that consume them.
 *
 ********************************************************************/

'use strict';

const { chainIndex } = require('../../../lib/chain_index.js');

const CONFIRMED_PENDING_WINDOW = 500;
const CONFIRMED_INDEXED_PAGE_SIZE = 200;
const LIST_PAYLOAD_LIMIT = 4096;
const MEMPOOL_ROW_CACHE_LIMIT = 1000;

const DecoderConnector = require('../../../connectors/decoder.js');
const { getLogger } = require('../../../observability');
const log = getLogger();

// A node mempool count older than this reads as unknown rather than current.
const NODE_MEMPOOL_MAX_AGE_MS = 2 * 60 * 1000;
const mempoolTtl = (db) => parseInt(db.configInfo.env.MEMPOOL_COUNT_CACHE_MS, 10) || 15000;
const mempoolFeedTtl = (db) => parseInt(
    db.configInfo && db.configInfo.env && db.configInfo.env.MEMPOOL_FEED_CACHE_MS,
    10
) || 2000;
const confirmedPendingTtl = (db) => parseInt(db.configInfo.env.CONFIRMED_PENDING_CACHE_MS, 10) || 2000;
const mempoolWindow = (limit) => Math.max(1, Math.min(Number(limit) || 200, 500));
function decoderMempoolUrl(db, code, parsed){ return DecoderConnector.resolveDecoderUrl(parsed && parsed.coin, parsed && parsed.network, (db.decoderApiUrl || {})[code] || null); }
function ageNodeMempoolCount(snapshot, now){
    if(!snapshot || !Object.prototype.hasOwnProperty.call(snapshot, 'node_updated_at')) return snapshot;
    const updatedAt = Number(snapshot.node_updated_at); return Number.isFinite(updatedAt) && updatedAt > 0 && now - updatedAt < NODE_MEMPOOL_MAX_AGE_MS ? snapshot : Object.assign({}, snapshot, { node_tx_count: null });
}
// Build the cached snapshot from a reply. A present but non-positive read_ok_at (a decoder with no DB yet) or a stale
// reply without one has no good read behind it; only a reply lacking the property (an older decoder) is stamped now.
function snapshotValue(reply, now){
    const reportedOkAt = Number(reply.read_ok_at), reported = Object.prototype.hasOwnProperty.call(reply, 'read_ok_at'), okAt = Number.isFinite(reportedOkAt) && reportedOkAt > 0 ? reportedOkAt : (reported || reply.stale === true ? null : now);
    const value = { node_tx_count: typeof reply.node_tx_count === 'number' && reply.node_tx_count >= 0 ? reply.node_tx_count : null, total: Number(reply.total) || 0, rows: reply.rows, read_ok_at: okAt };
    if(Object.prototype.hasOwnProperty.call(reply, 'node_updated_at')) value.node_updated_at = reply.node_updated_at; return { okAt, value: ageNodeMempoolCount(value, now) };
}

// Stamp the decoder-DB feed only after it returns; answer null when it fails.
async function readMempoolFeedFromDb(db, config, limit){
    const rows = await db.getDecoderMempoolRows(config, limit, { nullOnFailure: true });
    return rows === null ? null : { rows, read_ok_at: Date.now() };
}

function pendingAmount(value){
    const text = String(value == null ? '' : value);
    return /^\d+(?:\.\d+)?$/.test(text) ? text : null;
}

function pendingDestination(value){
    const text = String(value == null ? '' : value);
    return text.length ? text : null;
}

function pendingLeg(credits, debits, row, tick, amount, destination){
    tick = String(tick == null ? '' : tick);
    amount = pendingAmount(amount);
    destination = pendingDestination(destination);
    const source = pendingDestination(row && row.source);
    if(!tick.length || amount === null || destination === null || source === null) return false;
    credits.push({ address: destination, tick, amount });
    debits.push({ address: source, tick, amount });
    return true;
}

class DecoderFeedReaders {
    async getDecoderMempoolTransaction(config, hash){
        const parsed = await this.parseCoinCode(config.coin);
        const apiUrl = decoderMempoolUrl(this, config.coin, parsed);
        const dbName = this.decoderDb ? this.decoderDb[config.coin] : null;
        if(!apiUrl && !this.util.isNull(dbName) && /^[A-Za-z0-9_$]+$/.test(dbName)){
            const base = `SELECT m.tx_hash, m.source, m.data`;
            const tail = ` FROM \`${dbName}\`.mempool_transactions m
                           WHERE m.tx_hash=? AND m.data IS NOT NULL AND m.data != ''
                           LIMIT 1`;
            try {
                const rows = await this.doDecoderQuery(config,
                    base + ', UNIX_TIMESTAMP(m.first_seen) AS first_seen' + tail, [hash]);
                if(rows && rows.length) return rows[0];
            } catch(error){
                try {
                    const rows = await this.doDecoderQuery(config, base + tail, [hash]);
                    if(rows && rows.length) return Object.assign({ first_seen: null }, rows[0]);
                } catch(_){
                    throw error;
                }
            }
        }
        const feed = await this.getDecoderMempoolFeed(config, 500);
        if(feed === null) throw new Error('decoder mempool unavailable');
        const found = (feed.rows || []).find(row =>
            String(row && row.tx_hash || '').toLowerCase() === String(hash).toLowerCase());
        if(found) return found;
        return feed.saturated ? { lookup_incomplete: true } : null;
    }

    decodeMempoolRowCached(config, row){
        if(!row) return null;
        const coin = String(config && config.coin || '');
        const hash = String(row.tx_hash || '').toLowerCase();
        if(!hash) return this.decodeMempoolRow(row);
        const fingerprint = [row.source, row.first_seen,
            Buffer.isBuffer(row.data) ? row.data.toString('utf8') : row.data].join('\u0000');
        const now = Date.now(), ttl = mempoolFeedTtl(this);
        this._mempoolDecodedCache = this._mempoolDecodedCache || new Map();
        const key = coin + ':' + hash;
        const hit = this._mempoolDecodedCache.get(key);
        if(hit && hit.fingerprint === fingerprint && now - hit.at < ttl) return hit.decoded;
        const decoded = this.decodeMempoolRow(row);
        this._mempoolDecodedCache.delete(key);
        this._mempoolDecodedCache.set(key, { at: now, decoded, fingerprint, summary: null });
        while(this._mempoolDecodedCache.size > MEMPOOL_ROW_CACHE_LIMIT)
            this._mempoolDecodedCache.delete(this._mempoolDecodedCache.keys().next().value);
        return decoded;
    }

    pendingLegsCached(config, row){
        const key = config && row && row.tx_hash
            ? String(config.coin || '') + ':' + String(row.tx_hash).toLowerCase()
            : null;
        const cached = key && this._mempoolDecodedCache && this._mempoolDecodedCache.get(key);
        if(cached && cached.decoded === row){
            if(!cached.pending) cached.pending = this.pendingLegs(row);
            return cached.pending;
        }
        return this.pendingLegs(row);
    }

    pendingListRow(row, config){
        const key = config && row && row.tx_hash
            ? String(config.coin || '') + ':' + String(row.tx_hash).toLowerCase()
            : null;
        const cached = key && this._mempoolDecodedCache && this._mempoolDecodedCache.get(key);
        if(cached && cached.decoded === row && cached.summary) return cached.summary;
        const data = row && row.data == null ? null : String(row.data);
        const { pending: _pending, ...fields } = row || {};
        const publicRow = Object.assign({}, fields, {
            data: data == null ? null : data.slice(0, LIST_PAYLOAD_LIMIT)
        });
        const legs = Array.isArray(row && row.pending && row.pending.credits)
            && row.pending.credits.length > 0
            ? row.pending.credits
            : this.pendingLegsCached(config, row).credits;
        if(!legs.length){
            if(cached && cached.decoded === row) cached.summary = publicRow;
            return publicRow;
        }
        let total = '0';
        for(const leg of legs) total = this.util.bcadd(total, leg.amount, 64).toFixed();
        publicRow.recipient_count = legs.length;
        publicRow.recipient_total = total;
        publicRow.recipient_tick = legs[0].tick;
        if(legs.length === 1) publicRow.recipient_address = legs[0].address;
        if(legs.length > 1){
            delete publicRow.data;
            publicRow.data_length = data == null ? 0 : data.length;
        }
        if(cached && cached.decoded === row) cached.summary = publicRow;
        return publicRow;
    }

    // Live mempool snapshot over the decoder's JSON-RPC API (getmempool), the
    // ONLY live-mempool path for an explorer serving from synced replicas:
    // mempool_transactions is deliberately excluded from xchain-sync replication
    // (node-local, non-deterministic), so on a replica deployment the colocated
    // decoder-DB reads below see a permanently empty table. When a decoder API
    // endpoint resolves for the coin (DECODER_API_URL_<COIN>_<NETWORK> >
    // config-derived decoderApiUrl > DECODER_API_URL, same chain as /status's
    // decoder_health), this snapshot is preferred by the mempool readers; a
    // deployment with no endpoint (e.g. a single-box regtest stack whose decoder
    // DB is truly colocated) falls back to the direct DB path unchanged.
    // Cached per coin for MEMPOOL_COUNT_CACHE_MS (default 15s). The decoder never errors
    // a failed read: it answers stale:true with its last window, so a stale reply or a
    // transport failure is served only within two TTLs of the last good read, then null.
    async getDecoderMempoolSnapshot(config, feedPath, refresh){
        // Refresh the feed on its short TTL, but judge staleness on the count TTL (the decoder caches its own reply).
        const code = config.coin, ttl = feedPath ? mempoolFeedTtl(this) : mempoolTtl(this), staleLimit = 2 * mempoolTtl(this), now = Date.now();
        const cacheName = feedPath ? '_mempoolFeedApiCache' : '_mempoolApiCache';
        this[cacheName] = this[cacheName] || {};
        const cache = this[cacheName], hit = cache[code];
        if(!refresh && hit && (now - hit.t) < ttl) return ageNodeMempoolCount(hit.v, now);
        const url = decoderMempoolUrl(this, code, await this.parseCoinCode(code));
        if(!url) return null;
        try {
            const reply = await new DecoderConnector(url).getmempool(500);
            if(!reply || !Array.isArray(reply.rows)) return (cache[code] = { t: now, v: null, okAt: null, malformed: true }).v;
            const { okAt, value } = snapshotValue(reply, now);
            // A stale reply, or one with no good read behind it, never refreshes the cache clock, so the decoder is asked again.
            if(reply.stale === true || okAt === null){ const usable = okAt && (now - okAt) < staleLimit ? value : null;
                return (cache[code] = { t: now - ttl, v: usable, okAt, stale: true, unavailable: usable === null }).v; }
            return (cache[code] = { t: now, v: value, okAt }).v;
        } catch(e){
            log.warn('DECODER_MEMPOOL_UNAVAILABLE', { method: 'getDecoderMempoolSnapshot', code, err: e && e.message ? e.message : e });
            const okAt = hit ? hit.okAt : undefined, stale = Boolean(hit && hit.stale);
            const value = hit && hit.v && Number.isFinite(Number(okAt)) && now - Number(okAt) < staleLimit ? ageNodeMempoolCount(hit.v, now) : null;
            return (cache[code] = { t: stale ? now - ttl : now, v: value, okAt, stale, unavailable: value === null }).v;
        }
    }

    // The mempool window the /api/mempool page and the WebSocket diff read, with the time
    // it was read. null when no trustworthy window exists: a configured endpoint past its
    // stale limit, or a decoder DB read that failed, so neither reads as a fresh empty mempool.
    async getDecoderMempoolFeed(config, limit, options){
        const code = config.coin, parsed = await this.parseCoinCode(code), max = mempoolWindow(limit);
        if(!decoderMempoolUrl(this, code, parsed)) return readMempoolFeedFromDb(this, config, limit);
        const refresh = Boolean(options && options.refresh);
        const staleLimit = 2 * mempoolTtl(this), snap = await this.getDecoderMempoolSnapshot(config, true, refresh);
        const hit = (this._mempoolFeedApiCache || {})[code], okAt = snap && snap.read_ok_at ? snap.read_ok_at : hit && hit.okAt;
        if(hit && hit.malformed) return readMempoolFeedFromDb(this, config, limit);
        if(!snap || !okAt || (Date.now() - okAt) >= staleLimit) return null;
        const rows = snap.rows.slice(0, max);
        return {
            rows,
            read_ok_at: okAt,
            saturated: Number(snap.total) > rows.length
        };
    }

    async getDecoderConfirmedTransaction(config, hash){
        const dbName = this.decoderDb ? this.decoderDb[config.coin] : null;
        if(this.util.isNull(dbName) || !/^[A-Za-z0-9_$]+$/.test(dbName)) return null;
        const query = `SELECT it.hash AS tx_hash, t.block_index, b.block_time,
                              ia.address AS source,
                              UPPER(SUBSTRING_INDEX(t.data, '|', 1)) AS action,
                              t.data
                       FROM \`${dbName}\`.transactions t
                       INNER JOIN \`${dbName}\`.index_transactions it ON (it.id=t.tx_hash_id)
                       LEFT JOIN \`${dbName}\`.index_addresses ia ON (ia.id=t.source_id)
                       INNER JOIN \`${dbName}\`.blocks b ON (b.block_index=t.block_index)
                       WHERE it.hash=? AND t.data IS NOT NULL AND t.data != ''
                       LIMIT 1`;
        const rows = await this.doDecoderQuery(config, query, [hash]);
        if(!rows || !rows.length) return null;
        const row = rows[0];
        return {
            tx_hash: row.tx_hash,
            block_index: chainIndex(row.block_index),
            block_time: chainIndex(row.block_time),
            source: row.source || null,
            action: row.action || null,
            data: row.data
        };
    }

    // Read every decoder transaction above the indexer's committed height in one
    // decoder statement. The LEFT join from the tip row preserves decoder_tip when
    // the gap contains no action-carrying transactions.
    async getDecoderConfirmedPending(config){
        const dbName = this.decoderDb ? this.decoderDb[config.coin] : null;
        if(this.util.isNull(dbName) || !/^[A-Za-z0-9_$]+$/.test(dbName)) return null;
        const now = Date.now(), ttl = confirmedPendingTtl(this);
        this._confirmedPendingCache = this._confirmedPendingCache || {};
        const hit = this._confirmedPendingCache[config.coin];
        if(hit && (now - hit.t) < ttl) return hit.v;
        try {
            const lastBlock = await this.getMaxBlockIndex(config);
            const query = `SELECT p.tx_hash, p.block_index, p.block_time, p.source,
                                  p.action, p.data, tip.decoder_tip
                           FROM (SELECT MAX(block_index) AS decoder_tip
                                 FROM \`${dbName}\`.blocks) tip
                           LEFT JOIN (
                               SELECT it.hash AS tx_hash, t.block_index, b.block_time,
                                      ia.address AS source,
                                      UPPER(SUBSTRING_INDEX(t.data, '|', 1)) AS action,
                                      t.data
                               FROM \`${dbName}\`.transactions t
                               INNER JOIN \`${dbName}\`.index_transactions it ON (it.id=t.tx_hash_id)
                               LEFT JOIN \`${dbName}\`.index_addresses ia ON (ia.id=t.source_id)
                               INNER JOIN \`${dbName}\`.blocks b ON (b.block_index=t.block_index)
                               WHERE t.block_index > ? AND t.data IS NOT NULL AND t.data != ''
                               ORDER BY t.block_index DESC, t.tx_index DESC
                               LIMIT ${CONFIRMED_PENDING_WINDOW}
                           ) p ON 1=1
                           ORDER BY p.block_index DESC`;
            const results = await this.doDecoderQuery(config, query, [lastBlock]);
            const first = results && results[0];
            const rows = (results || []).filter(row => row.tx_hash != null).map(row => ({
                    tx_hash: row.tx_hash, block_index: chainIndex(row.block_index),
                    block_time: chainIndex(row.block_time),
                    source: row.source || null, action: row.action || null, data: row.data
                }));
            const value = {
                rows,
                saturated: rows.length >= CONFIRMED_PENDING_WINDOW,
                last_block: chainIndex(lastBlock),
                decoder_tip: chainIndex(first && first.decoder_tip)
            };
            this._confirmedPendingCache[config.coin] = { t: now, v: value };
            return value;
        } catch(e){
            log.warn('DECODER_CONFIRMED_PENDING_UNAVAILABLE', { method: 'getDecoderConfirmedPending', coin: config.coin, err: e && e.message ? e.message : e });
            return null;
        }
    }

    // Page the decoder rows newly covered by the indexer's committed tip. The
    // caller owns the (block_index, tx_index) cursor, so neither this reader nor
    // the WebSocket detector retains a backlog-sized hash set.
    async getDecoderConfirmedIndexed(config, cursor, throughBlock){
        const dbName = this.decoderDb ? this.decoderDb[config.coin] : null;
        if(this.util.isNull(dbName) || !/^[A-Za-z0-9_$]+$/.test(dbName)) return null;
        const block = chainIndex(cursor && cursor.block);
        const tx = chainIndex(cursor && cursor.tx);
        const through = chainIndex(throughBlock);
        if(block === null || through === null) return null;
        const insideBlock = tx !== null;
        const after = insideBlock
            ? '(t.block_index > ? OR (t.block_index = ? AND t.tx_index > ?))'
            : 't.block_index > ?';
        const args = insideBlock ? [block, block, tx, through] : [block, through];
        try {
            const query = `SELECT it.hash AS tx_hash, t.block_index, t.tx_index,
                                  b.block_time, ia.address AS source,
                                  UPPER(SUBSTRING_INDEX(t.data, '|', 1)) AS action,
                                  t.data
                           FROM \`${dbName}\`.transactions t
                           INNER JOIN \`${dbName}\`.index_transactions it ON (it.id=t.tx_hash_id)
                           LEFT JOIN \`${dbName}\`.index_addresses ia ON (ia.id=t.source_id)
                           INNER JOIN \`${dbName}\`.blocks b ON (b.block_index=t.block_index)
                           WHERE ${after} AND t.block_index <= ?
                             AND t.data IS NOT NULL AND t.data != ''
                           ORDER BY t.block_index ASC, t.tx_index ASC
                           LIMIT ${CONFIRMED_INDEXED_PAGE_SIZE}`;
            const results = await this.doDecoderQuery(config, query, args);
            const rows = (results || []).filter(row => row.tx_hash != null).map(row => ({
                tx_hash: row.tx_hash, block_index: chainIndex(row.block_index),
                tx_index: chainIndex(row.tx_index), block_time: chainIndex(row.block_time),
                source: row.source || null, action: row.action || null, data: row.data
            }));
            return { rows, complete: rows.length < CONFIRMED_INDEXED_PAGE_SIZE };
        } catch(e){
            log.warn('DECODER_CONFIRMED_INDEXED_UNAVAILABLE', { method: 'getDecoderConfirmedIndexed', coin: config.coin, err: e && e.message ? e.message : e });
            return null;
        }
    }

    // Resolve compact decoder address ids in one bulk statement for a whole request.
    async getDecoderAddressesByIds(config, ids){
        const dbName = this.decoderDb ? this.decoderDb[config.coin] : null;
        if(this.util.isNull(dbName) || !/^[A-Za-z0-9_$]+$/.test(dbName)) return new Map();
        const unique = [...new Set((ids || []).map(String).filter(id => /^(?:0|[1-9]\d*)$/.test(id)))];
        if(!unique.length) return new Map();
        const marks = unique.map(() => '?').join(',');
        const rows = await this.doDecoderQuery(config,
            `SELECT id, address FROM \`${dbName}\`.index_addresses WHERE id IN (${marks})`, unique);
        return new Map((rows || []).map(row => [String(row.id), row.address]));
    }

    // Parse the two pending SEND layouts without consulting either database.
    pendingLegs(row){
        const credits = [], debits = [];
        if(!row || String(row.action || '').toUpperCase() !== 'SEND' || row.data == null)
            return { credits, debits };
        const parts = (Buffer.isBuffer(row.data) ? row.data.toString('utf8') : String(row.data)).split('|');
        if(parts[0].toUpperCase() !== 'SEND') return { credits, debits };
        if(parts[1] === '0'){
            if(parts.length < 5 || parts.length > 6 || !pendingLeg(credits, debits, row, parts[2], parts[3], parts[4]))
                return { credits: [], debits: [] };
            return { credits, debits };
        }
        if(parts[1] !== '1' || parts.length < 5) return { credits, debits };
        const tick = parts[2], fields = parts.slice(3);
        const legFields = fields.length % 2 === 0 ? fields : fields.slice(0, -1);
        if(legFields.length < 2) return { credits, debits };
        for(let i = 0; i < legFields.length; i += 2)
            if(!pendingLeg(credits, debits, row, tick, legFields[i], legFields[i + 1]))
                return { credits: [], debits: [] };
        return { credits, debits };
    }
}

module.exports = DecoderFeedReaders.prototype;
