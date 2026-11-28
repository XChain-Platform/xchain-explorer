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

const TRANSACTION_HASHES_SQL = `SELECT t.block_index, t.tx_index, h.hash AS tx_hash
                                FROM transactions t
                                JOIN index_transactions h ON (h.id=t.tx_hash_id)
                                WHERE t.block_index >= ? AND t.block_index <= ?
                                ORDER BY t.block_index ASC, t.tx_index ASC`;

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
        const txRows = await db.doQuery(config, TRANSACTION_HASHES_SQL, [Math.min(...heights), Math.max(...heights)]);
        for(const tx of txRows || []){
            const height = Number(tx.block_index);
            if(!hashesByHeight.has(height)) hashesByHeight.set(height, []);
            hashesByHeight.get(height).push(tx.tx_hash);
        }
    }
    for(const row of rows){
        const height = Number(row.block_index === undefined ? row.tip : row.block_index);
        row.block_identity = composeBlockIdentity(row, hashesByHeight.get(height) || []);
    }
    return rows;
}

module.exports = { attachBlockIdentities, composeBlockIdentity, identityOf, TRANSACTION_HASHES_SQL };
