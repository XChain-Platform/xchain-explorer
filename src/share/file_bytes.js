/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *
 **********************************************************************
 *
 * XChain Explorer - the bytes of a FILE for a card
 *
 * One statement for everything about the FILE, one for its bytes, whether it is
 * stored in one part or in many. Sizes are checked before bytes are read where
 * the chain tells them, and parts are checked against the digests it holds.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const compression = require('../http/compression.js');
const multipart = require('../explorer/multipart_file.js');
const { FILE_CARD_QUERY, storedBytesQuery } = require('../db/share_sql.js');
const { MAX_PICTURE_BYTES } = require('./budget.js');

// A picture within the size limit in the smallest sensible parts stays below this.
const MAX_PARTS = 512;
const READS_FOR_FILE = 2;

async function storedRows(db, coin, hashes){
    const query = storedBytesQuery(db.decoderDb && db.decoderDb[coin], hashes.length);
    if(!query) return new Map();
    const rows = await db.doDecoderQuery({ coin, data: {} }, query, [MAX_PICTURE_BYTES, ...hashes]);
    return new Map((rows || []).map(row => [String(row.hash), row]));
}

async function inflated(bytes, action, selector){
    if(!bytes || !bytes.length || bytes.length > MAX_PICTURE_BYTES) return null;
    const served = await compression.resolveServedBytes(bytes, action, { ...selector, maxOutputBytes: MAX_PICTURE_BYTES });
    return served.storedForm || served.bytes.length > MAX_PICTURE_BYTES ? null : served.bytes;
}

/**
 * The bytes of a FILE in one part, when its transaction is already known.
 * Spends one read.
 */
async function plainFileBytes(db, budget, coin, { hash, ordinal, count }){
    if(!hash || !budget.spend(1)) return null;
    const row = (await storedRows(db, coin, [String(hash)])).get(String(hash));
    if(!row) return null;
    return inflated(row.raw_data, row.data, {
        fileOrdinal: ordinal == null ? null : Number(ordinal), fileCount: count == null ? null : Number(count)
    });
}

async function partsBytes(db, budget, coin, rows){
    const record = multipart.recordFromRows(rows, db.util);
    const total = record.total_parts;
    if(record.kind !== 'manifest' || multipart.refusalForMultipart(record)) return null;
    if(!(total > 0 && total <= MAX_PARTS) || !(record.total_bytes <= MAX_PICTURE_BYTES)) return null;
    if(record.parts.length !== total || record.parts.some((part, index) => part.position !== index || !part.tx_hash)) return null;
    if(!record.manifest_tx_hash || !budget.spend(1)) return null;
    const stored = await storedRows(db, coin, [record.manifest_tx_hash, ...record.parts.map(part => part.tx_hash)].map(String));
    const chunks = [];
    for(const part of record.parts){
        const bytes = stored.get(String(part.tx_hash))?.raw_data;
        if(!bytes || bytes.length !== part.byte_length) return null;
        if(crypto.createHash('sha256').update(bytes).digest('hex') !== part.part_digest.toLowerCase()) return null;
        chunks.push(bytes);
    }
    const manifest = stored.get(String(record.manifest_tx_hash));
    return manifest ? inflated(Buffer.concat(chunks), manifest.data, {}) : null;
}

/**
 * The bytes of any FILE by its action index. Spends two reads at most.
 *
 * @returns {Promise<Buffer|null>} null for an unknown, gated, incomplete,
 *          too large or damaged FILE, and when the card has no reads left
 */
async function fileBytes(db, budget, coin, index){
    if(!db.pools || !db.pools[coin] || budget.readsLeft < READS_FOR_FILE) return null;
    budget.spend(1);
    const rows = await db.doQuery({ coin, data: {} }, FILE_CARD_QUERY, [index, MAX_PARTS + 1]);
    const first = rows && rows[0];
    if(!first || Number(first.gated) === 1) return null;
    if(first.manifest_action_index != null) return partsBytes(db, budget, coin, rows);
    return plainFileBytes(db, budget, coin, { hash: first.file_tx_hash, ordinal: first.file_ordinal, count: first.file_count });
}

module.exports = { fileBytes, plainFileBytes };
