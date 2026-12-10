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
 * Build the private identity used to detect a block replacement.
 */

'use strict';

const crypto = require('crypto');

const TRANSACTION_IDS_SQL = `SELECT t.block_index, t.tx_index, t.tx_hash_id
                             FROM transactions t
                             WHERE t.block_index >= ? AND t.block_index <= ?
                             ORDER BY t.block_index ASC, t.tx_index ASC`;

const TRANSACTION_HASHES_SQL = `SELECT t.block_index, t.tx_index, t.tx_hash_id, h.hash AS tx_hash
                                FROM transactions t
                                JOIN index_transactions h ON (h.id=t.tx_hash_id)
                                WHERE t.block_index >= ? AND t.block_index <= ?
                                ORDER BY t.block_index ASC, t.tx_index ASC`;

const identityCache = new WeakMap();
const IDENTITY_CACHE_LIMIT = 2048;

function value(row, field){
    return row[field] === undefined || row[field] === null ? null : String(row[field]);
}

function transactionFingerprint(hashes){
    const digest = crypto.createHash('sha256');
    for(const hash of hashes){
        const text = hash === undefined || hash === null ? '' : String(hash);
        digest.update(String(Buffer.byteLength(text)) + ':');
        digest.update(text);
    }
    return digest.digest('hex');
}

function composeBlockIdentity(row, hashes){
    const ledger = value(row, 'block_hash');
    const actions = value(row, 'actions_hash');
    if(ledger === null && actions === null) return null;
    const blockTime = value(row, 'block_time') || '';
    return (ledger || '') + '/' + (actions || '') + '/' + blockTime + '/' + transactionFingerprint(hashes);
}

function identityOf(row){
    if(Object.prototype.hasOwnProperty.call(row, 'block_identity')) return row.block_identity;
    return value(row, 'block_hash');
}

function identitySeed(row){
    return [value(row, 'block_hash'), value(row, 'actions_hash'), value(row, 'block_time')].join('/');
}

function transactionKey(row){
    if(row.tx_hash_id !== undefined && row.tx_hash_id !== null) return 'id:' + String(row.tx_hash_id);
    return 'hash:' + String(row.tx_hash === undefined || row.tx_hash === null ? '' : row.tx_hash);
}

function rowsByHeight(rows, field){
    const grouped = new Map();
    for(const row of rows || []){
        const height = Number(row.block_index);
        if(!grouped.has(height)) grouped.set(height, []);
        grouped.get(height).push(field(row));
    }
    return grouped;
}

function equalKeys(left, right){
    if(left.length !== right.length) return false;
    return left.every((item, index) => item === right[index]);
}

function cacheFor(db){
    let cache = identityCache.get(db);
    if(!cache){
        cache = new Map();
        identityCache.set(db, cache);
    }
    return cache;
}

function setCachedIdentity(cache, key, row, transactions){
    const transactionKeys = transactions.map(transactionKey);
    const hashes = transactions.map((tx) => tx.tx_hash);
    row.block_identity = composeBlockIdentity(row, hashes);
    if(cache.has(key)) cache.delete(key);
    else if(cache.size >= IDENTITY_CACHE_LIMIT) cache.delete(cache.keys().next().value);
    cache.set(key, { seed: identitySeed(row), transactionKeys, identity: row.block_identity });
}

async function attachChangedTransactionIds(db, config, rows, heights, transactionsByHeight, cache, coin){
    const ids = [];
    for(const transactions of transactionsByHeight.values())
        for(const tx of transactions)
            if(tx.tx_hash_id !== undefined && tx.tx_hash_id !== null) ids.push(tx.tx_hash_id);
    let hashesById = new Map();
    if(ids.length){
        const uniqueIds = [...new Set(ids.map(String))];
        const placeholders = uniqueIds.map(() => '?').join(',');
        const sql = `SELECT id AS tx_hash_id, hash AS tx_hash FROM index_transactions WHERE id IN (${placeholders})`;
        const hashRows = await db.doQuery(config, sql, uniqueIds);
        hashesById = new Map((hashRows || []).map((row) => [String(row.tx_hash_id), row.tx_hash]));
    }
    for(let index = 0; index < rows.length; index++){
        const transactions = transactionsByHeight.get(heights[index]) || [];
        const complete = transactions.map((tx) => Object.assign({}, tx, {
            tx_hash: tx.tx_hash === undefined ? hashesById.get(String(tx.tx_hash_id)) : tx.tx_hash
        }));
        setCachedIdentity(cache, coin + ':' + heights[index], rows[index], complete);
    }
}

async function attachBlockIdentities(db, config, rows){
    if(!rows || !rows.length) return rows;
    const strongRows = rows.filter((row) => Object.prototype.hasOwnProperty.call(row, 'block_time'));
    if(!strongRows.length){
        for(const row of rows) row.block_identity = value(row, 'block_hash');
        return rows;
    }
    const hashedRows = strongRows.filter((row) => value(row, 'block_hash') !== null || value(row, 'actions_hash') !== null);
    let hashesByHeight = new Map();
    if(hashedRows.length){
        const heights = hashedRows.map((row) => Number(row.block_index === undefined ? row.tip : row.block_index));
        const low = Math.min(...heights);
        const high = Math.max(...heights);
        const cache = cacheFor(db);
        const coin = String(config.coin || '');
        const cachedRows = hashedRows.map((row) => {
            const height = Number(row.block_index === undefined ? row.tip : row.block_index);
            return cache.get(coin + ':' + height);
        });
        const seedsMatch = cachedRows.every((cached, index) => cached && cached.seed === identitySeed(hashedRows[index]));
        if(seedsMatch){
            const idRows = await db.doQuery(config, TRANSACTION_IDS_SQL, [low, high]);
            const transactionsByHeight = rowsByHeight(idRows, (tx) => tx);
            const idsByHeight = rowsByHeight(idRows, transactionKey);
            const idsMatch = heights.every((height, index) =>
                equalKeys(cachedRows[index].transactionKeys, idsByHeight.get(height) || []));
            if(idsMatch){
                for(let index = 0; index < heights.length; index++)
                    hashedRows[index].block_identity = cachedRows[index].identity;
            } else {
                await attachChangedTransactionIds(db, config, hashedRows, heights, transactionsByHeight, cache, coin);
            }
        }
        if(hashedRows.some((row) => !Object.prototype.hasOwnProperty.call(row, 'block_identity'))){
            const txRows = await db.doQuery(config, TRANSACTION_HASHES_SQL, [low, high]);
            hashesByHeight = rowsByHeight(txRows, (tx) => tx.tx_hash);
            const transactionsByHeight = rowsByHeight(txRows, (tx) => tx);
            for(const row of hashedRows){
                const height = Number(row.block_index === undefined ? row.tip : row.block_index);
                setCachedIdentity(cache, coin + ':' + height, row, transactionsByHeight.get(height) || []);
            }
        }
    }
    for(const row of rows){
        if(Object.prototype.hasOwnProperty.call(row, 'block_identity')) continue;
        const height = Number(row.block_index === undefined ? row.tip : row.block_index);
        row.block_identity = composeBlockIdentity(row, hashesByHeight.get(height) || []);
    }
    return rows;
}

module.exports = { attachBlockIdentities, composeBlockIdentity, identityOf, TRANSACTION_HASHES_SQL, TRANSACTION_IDS_SQL };
