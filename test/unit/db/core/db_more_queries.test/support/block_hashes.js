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
 * Hash-only block identity reader used by the WebSocket reorg check.
 */

'use strict';

const { sinon, expect, makeDb, cfg } = require('./helpers.js');
const { composeBlockIdentity } = require('../../../../../../src/db/connection/block_identity.js');

describe('Database#getBlockHashesSince', function () {
    afterEach(function () { sinon.restore(); });

    it('binds the cursor and limit to the ledger-hash identity query', async function () {
        const db = makeDb();
        let captured;
        sinon.stub(db, 'doQuery').callsFake(async (_config, sql, args) => {
            if(String(sql).includes('FROM transactions t'))
                return [{ block_index: 11, tx_index: 4, tx_hash: 'tx-a' }];
            captured = { sql: String(sql), args };
            return [{ block_index: 11, block_time: 99, block_hash: 'abc', actions_hash: 'def' }];
        });
        const rows = await db.getBlockHashesSince(cfg(), 10, 2);
        expect(captured.args).to.deep.equal([10, 2]);
        expect(captured.sql).to.include('t1.id=b1.ledger_hash_id');
        expect(captured.sql).to.include('t2.id=b1.actions_hash_id');
        expect(captured.sql).to.include('b1.block_index > ?');
        expect(rows[0].block_identity).to.equal(composeBlockIdentity(rows[0], ['tx-a']));
    });

    it('returns an empty array when the query has no result set', async function () {
        const db = makeDb();
        sinon.stub(db, 'doQuery').resolves(false);
        expect(await db.getBlockHashesSince(cfg(), 10, 2)).to.deep.equal([]);
    });
});
