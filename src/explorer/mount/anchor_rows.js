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
 ********************************************************************/

'use strict';

const merkle = require('../../consensus/merkle.js');
const { getLogger } = require('../../observability');

const log = getLogger();

function routeKeys(explorer, req, res){
    const coin = String(req.params.coin || '').toUpperCase();
    if(!explorer.db.pools || !explorer.db.pools[coin]){
        res.status(404).json({ error: 'Unknown coin', code: 'UNKNOWN_COIN' });
        return null;
    }
    const network = String(req.params.network || '');
    const rowRoot = String(req.params.rowRoot || '');
    if(!/^(mainnet|testnet|regtest)$/.test(network)){
        res.status(400).json({ error: 'Invalid network', code: 'INVALID_NETWORK' });
        return null;
    }
    if(!/^[0-9a-f]{64}$/.test(rowRoot)){
        res.status(400).json({ error: 'Invalid row root', code: 'INVALID_ROW_ROOT' });
        return null;
    }
    const gate = explorer.mirrorGate(coin);
    if(gate.blocked){
        res.status(503).json(explorer.mirrorBlockedBody(gate.blocked));
        return null;
    }
    return { coin, network, rowRoot };
}

function pageOptions(query){
    const q = query || {};
    let limit = 100, after = -1;
    if(q.limit !== undefined){
        if(!/^\d+$/.test(String(q.limit)) || Number(q.limit) < 1 || Number(q.limit) > 100)
            return { error: 'limit must be an integer from 1 to 100', code: 'INVALID_LIMIT' };
        limit = Number(q.limit);
    }
    if(q.after !== undefined){
        if(!/^\d+$/.test(String(q.after)) || !Number.isSafeInteger(Number(q.after)))
            return { error: 'after must be a non-negative integer', code: 'INVALID_CURSOR' };
        after = Number(q.after);
    }
    return { limit, after };
}

function buildProof(result, leafIndex){
    const batch = result.batch || {};
    const rows = Array.isArray(result.rows) ? result.rows : [];
    const count = Number(batch.row_count);
    if(!Number.isSafeInteger(count) || count < 1 || rows.length !== count)
        throw new Error('anchor row mirror is incomplete');
    const leaves = rows.map((row, index) => {
        if(Number(row.leaf_index) !== index || !/^[0-9a-f]{64}$/.test(String(row.leaf_hash)))
            throw new Error('anchor row mirror index is malformed');
        const leaf = merkle.leafHash(merkle.joinFields(['XCAROW', '1', row.kind, row.row_json]));
        if(merkle.toHex(leaf) !== row.leaf_hash) throw new Error('anchor row mirror leaf hash mismatch');
        return leaf;
    });
    if(merkle.toHex(merkle.fixedMerkleRoot(leaves)) !== batch.row_root)
        throw new Error('anchor row mirror root mismatch');
    const row = rows[leafIndex];
    if(!row) return null;
    const proof = merkle.fixedMerkleProof(leaves, leafIndex);
    return Object.assign({}, batch, row, { siblings: proof.siblings });
}

async function readRows(explorer, req, res, options){
    const keys = routeKeys(explorer, req, res);
    if(!keys) return null;
    const config = { coin: keys.coin, data: {} };
    const rows = await explorer.db.getAnchorRows(config, keys.network, keys.rowRoot, options);
    const result = rows && rows[0];
    if(!result){
        res.status(404).json({ error: 'Anchored row batch not found', code: 'ANCHOR_ROWS_NOT_FOUND' });
        return null;
    }
    return result;
}

async function processRowsRequest(explorer, req, res){
    try {
        const options = pageOptions(req.query);
        if(options.error) return res.status(400).json(options);
        const result = await readRows(explorer, req, res, options);
        if(result) return res.json(result);
    } catch(e){
        log.error('ANCHOR_ROWS_REQUEST_FAILED', { err: e && e.message });
        return res.status(500).json({ error: 'Server error', code: 'SERVER_ERROR' });
    }
}

async function processProofRequest(explorer, req, res){
    try {
        const raw = String(req.params.leafIndex || '');
        if(!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)))
            return res.status(400).json({ error: 'Invalid leaf index', code: 'INVALID_LEAF_INDEX' });
        const result = await readRows(explorer, req, res, { all: true });
        if(!result) return;
        const proof = buildProof(result, Number(raw));
        if(!proof) return res.status(404).json({ error: 'Leaf index is outside this batch', code: 'ANCHOR_ROW_NOT_FOUND' });
        return res.json(proof);
    } catch(e){
        log.error('ANCHOR_ROW_PROOF_REQUEST_FAILED', { err: e && e.message });
        return res.status(500).json({ error: 'Server error', code: 'SERVER_ERROR' });
    }
}

module.exports = { processRowsRequest, processProofRequest, pageOptions, buildProof };
