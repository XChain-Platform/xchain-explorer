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
 ********************************************************************/

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const Database = require('../../../../src/db/index.js');
const { HASH, SOURCE, DEST, config, row, makeDb } = require('./db_confirmed_pending_rest.test/support/fixtures.js');

function registerConfirmedByHashCases() {
    it('reads one confirmed decoder transaction by hash outside the list window', async function () {
        const db = makeDb();
        db.doDecoderQuery = sinon.stub().resolves([row()]);

        const result = await Database.prototype.getDecoderConfirmedTransaction.call(
            db, config(), HASH
        );

        expect(result).to.include({ tx_hash: HASH, block_index: '101' });
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('WHERE it.hash=?');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('LIMIT 1');
        expect(db.doDecoderQuery.firstCall.args[2]).to.deep.equal([HASH]);
    });

    it('marks a full window saturated and preserves indices above Number precision', async function () {
        const db = makeDb();
        db.getMaxBlockIndex = sinon.stub().resolves(BigInt('9007199254740992'));
        db.doDecoderQuery = sinon.stub().resolves(Array.from({ length: 500 }, (_, i) => ({
            ...row(String(i).padStart(64, '0')),
            block_index: BigInt('9007199254740993'),
            block_time: BigInt('9007199254740994'),
            decoder_tip: BigInt('9007199254740995')
        })));

        const result = await Database.prototype.getDecoderConfirmedPending.call(db, config());

        expect(result.saturated).to.equal(true);
        expect(result.last_block).to.equal('9007199254740992');
        expect(result.rows[0].block_index).to.equal('9007199254740993');
        expect(result.rows[0].block_time).to.equal('9007199254740994');
        expect(result.decoder_tip).to.equal('9007199254740995');
    });
}

describe('getDecoderConfirmedPending reader', function () {
    it('looks up one mempool transaction by hash without list paging', async function () {
        const db = makeDb();
        db.doDecoderQuery = sinon.stub().resolves([{
            tx_hash: HASH,
            source: SOURCE,
            data: `SEND|0|TOK|5|${DEST}`,
            first_seen: 1799999999
        }]);

        const result = await Database.prototype.getDecoderMempoolTransaction.call(
            db,
            config(),
            HASH.toLowerCase()
        );

        expect(result).to.include({ tx_hash: HASH, first_seen: 1799999999 });
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('WHERE m.tx_hash=?');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('LIMIT 1');
        expect(db.doDecoderQuery.firstCall.args[2]).to.deep.equal([HASH.toLowerCase()]);
        sinon.assert.notCalled(db.getDecoderMempoolFeed);
    });

    it('uses one capped decoder statement and caches the result per coin', async function () {
        const db = makeDb();
        db.getMaxBlockIndex = sinon.stub().resolves(100);
        db.doDecoderQuery = sinon.stub().resolves([Object.assign(row(), { decoder_tip: 102 })]);
        const first = await Database.prototype.getDecoderConfirmedPending.call(db, config());
        const second = await Database.prototype.getDecoderConfirmedPending.call(db, config());
        expect(first).to.deep.equal(second);
        expect(first).to.include({ last_block: '100', decoder_tip: '102', saturated: false });
        expect(first.rows[0]).to.include({ block_index: '101', block_time: '1800000000' });
        expect(db.doDecoderQuery.callCount).to.equal(1);
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('LIMIT 500');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('index_transactions');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('index_addresses');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('blocks');
    });

    registerConfirmedByHashCases();
});

describe('getDecoderConfirmedIndexed reader', function () {
    it('pages whole and partial blocks with one fixed-size ascending query', async function () {
        const db = makeDb();
        db.doDecoderQuery = sinon.stub().resolves([Object.assign(row(), { tx_index: 7 })]);

        const whole = await Database.prototype.getDecoderConfirmedIndexed.call(
            db, config(), { block: '100', tx: null }, '102'
        );
        const partial = await Database.prototype.getDecoderConfirmedIndexed.call(
            db, config(), { block: '101', tx: '6' }, '102'
        );

        expect(whole).to.deep.equal({
            rows: [Object.assign(row(), { block_index: '101', tx_index: '7', block_time: '1800000000' })],
            complete: true
        });
        expect(partial.rows[0].tx_index).to.equal('7');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('ORDER BY t.block_index ASC, t.tx_index ASC');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('LIMIT 200');
        expect(db.doDecoderQuery.firstCall.args[2]).to.deep.equal(['100', '102']);
        expect(db.doDecoderQuery.secondCall.args[2]).to.deep.equal(['101', '101', '6', '102']);
    });

    it('marks a full indexed page incomplete', async function () {
        const db = makeDb();
        db.doDecoderQuery = sinon.stub().resolves(Array.from({ length: 200 }, (_, i) => ({
            ...row(String(i).padStart(64, '0')), tx_index: i
        })));

        const page = await Database.prototype.getDecoderConfirmedIndexed.call(
            db, config(), { block: '100', tx: null }, '102'
        );

        expect(page.rows).to.have.length(200);
        expect(page.complete).to.equal(false);
    });
});
