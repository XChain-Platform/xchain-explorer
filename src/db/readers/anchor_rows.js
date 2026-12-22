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
 * XChain Explorer - anchored archive-row reads
 *
 * A form-2 archive batch and its exact row strings live in separate hub-mirror
 * tables. Each public request reads each table once. This keeps the statement count at two for a
 * ten-row batch and a thousand-row batch alike.
 *
 ********************************************************************/

'use strict';

function pathKeys(config){
    const path = config && config.data ? String(config.data.path || '') : '';
    const match = /\/api\/anchor_rows\/([^/]+)\/([^/?]+)\/?$/i.exec(path);
    return match ? { network: match[1], rowRoot: match[2] } : {};
}

function mirrorTables(db, config){
    const source = db.checkpointDb ? db.checkpointDb[config.coin] : null;
    if(!source || !/^[A-Za-z0-9_$]+$/.test(source.name))
        throw new Error('No co-located anchor-row mirror configured for coin ' + config.coin);
    const schema = '`' + source.name + '`.';
    return { batches: schema + 'anchor_root_batches', rows: schema + 'anchor_root_rows' };
}

function normalizeBatch(row){
    return {
        network: String(row.network), row_root: String(row.row_root).toLowerCase(),
        author: row.author == null ? null : String(row.author),
        batch_seq: Number(row.batch_seq), row_count: Number(row.row_count),
        match_count: Number(row.match_count), status: String(row.status),
        anchor_txid: row.anchor_txid == null ? null : String(row.anchor_txid).toLowerCase(),
        doge_block: row.doge_block == null ? null : Number(row.doge_block)
    };
}

function normalizeRows(indexRows){
    return (indexRows || []).map(row => {
        const leafIndex = Number(row.leaf_index);
        if(!Number.isSafeInteger(leafIndex) || leafIndex < 0)
            throw new Error('anchor row index is invalid');
        return {
            kind: String(row.kind), row_key: row.row_key == null ? null : String(row.row_key),
            leaf_index: leafIndex, leaf_hash: String(row.leaf_hash).toLowerCase(),
            row_json: String(row.row_json)
        };
    });
}

class AnchorRowReaders {
    async getAnchorRows(config, network, rowRoot, options){
        const fromPath = pathKeys(config);
        network = network || fromPath.network;
        rowRoot = rowRoot || fromPath.rowRoot;
        if(typeof network !== 'string' || !/^(mainnet|testnet|regtest)$/.test(network) ||
           typeof rowRoot !== 'string' || !/^[0-9a-f]{64}$/i.test(rowRoot)) return [null];
        rowRoot = rowRoot.toLowerCase();
        const tables = mirrorTables(this, config);
        const batches = await this.doQuery(config,
            `SELECT network, row_root, author, batch_seq, row_count, match_count,
                    status, anchor_txid, doge_block
               FROM ${tables.batches}
              WHERE network=? AND row_root=? AND status='anchored'
              LIMIT 1`, [network, rowRoot]);
        const batchRow = batches && batches[0];
        if(!batchRow) return [null];
        const opts = options || {};
        const after = Number.isSafeInteger(opts.after) && opts.after >= -1 ? opts.after : -1;
        const limit = Number.isSafeInteger(opts.limit) && opts.limit > 0 ? Math.min(opts.limit, 100) : 100;
        const page = opts.all === true ? '' : ' AND leaf_index > ? ORDER BY leaf_index ASC LIMIT ' + limit;
        const args = opts.all === true ? [network, rowRoot] : [network, rowRoot, after];
        const indexRows = await this.doQuery(config,
            `SELECT kind, row_key, leaf_index, leaf_hash, row_json
               FROM ${tables.rows}
              WHERE network=? AND row_root=?${page}` + (opts.all === true ? ' ORDER BY leaf_index ASC' : ''), args);
        return [{ batch: normalizeBatch(batchRow), rows: normalizeRows(indexRows) }];
    }
}

module.exports = AnchorRowReaders.prototype;
