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

const assert = require('assert');
const sinon = require('sinon');

const { getarchiveanchorbyroot } = require('../../../src/federation/archive_anchor');

const ROOT = 'ab'.repeat(32);
const PARAMS = { chain: 'BTC', network: 'mainnet', block_index: 700000,
    checkpoint_seq: 19, row_root: ROOT.toUpperCase(), row_count: 3 };
const CONTEXT = { dbConfig: { coin: 'DOGE' }, chain: { COIN: 'DOGE', NETWORK: 'mainnet' } };

describe('federation archive anchor by row root', function(){
    it('returns the matching form-2 anchor and confirmations', async () => {
        const db = { getMaxBlockIndex: sinon.stub().resolves(200),
            getArchiveRootAnchors: sinon.stub().resolves([{ status: 'valid', version: 3,
                txid: 'CD'.repeat(32), source: 'publisher', chain: 'BTC', network: 'mainnet',
                block_index: 700000, checkpoint_seq: 19, snapshot_block: 700000,
                match_batch_seq: 9, match_count: 2, row_root: ROOT, row_count: 3,
                block_index_doge: 198 }]) };
        const result = await getarchiveanchorbyroot({ ...CONTEXT, db }, PARAMS);
        assert.strictEqual(result.exists, true);
        assert.strictEqual(result.confirmations, 3);
        assert.strictEqual(result.row_root, ROOT);
        assert.strictEqual(result.txid, 'cd'.repeat(32));
        sinon.assert.calledOnceWithExactly(db.getArchiveRootAnchors, CONTEXT.dbConfig,
            'BTC', 'mainnet', 700000, 19, ROOT, 3);
    });

    it('rejects malformed roots before reading the database', async () => {
        const db = { getMaxBlockIndex: sinon.stub(), getArchiveRootAnchors: sinon.stub() };
        const result = await getarchiveanchorbyroot({ ...CONTEXT, db }, { ...PARAMS, row_root: 'no' });
        assert.match(result.error, /64-character hex/);
        sinon.assert.notCalled(db.getMaxBlockIndex);
        sinon.assert.notCalled(db.getArchiveRootAnchors);
    });

    it('applies an optional publisher filter without changing the content lookup', async () => {
        const db = { getMaxBlockIndex: sinon.stub().resolves(200),
            getArchiveRootAnchors: sinon.stub().resolves([{ source: 'other' }]) };
        const result = await getarchiveanchorbyroot({ ...CONTEXT, db }, { ...PARAMS, author: 'publisher' });
        assert.strictEqual(result.exists, false);
        sinon.assert.calledOnce(db.getArchiveRootAnchors);
    });
});
