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
const { COMPONENT_SCHEMAS } = require('../../../../docs/openapi.schemas.js');

const { HASH, OTHER_HASH, SOURCE, DEST, config, row, makeDb } = require('./db_confirmed_pending_rest.test/support/fixtures.js');

describe('confirmed pending SEND legs', function () {
    it('parses format 0 into one credit and debit', function () {
        const pending = makeDb().pendingLegs(row());
        expect(pending).to.deep.equal({
            credits: [{ address: DEST, tick: 'TOK', amount: '5' }],
            debits: [{ address: SOURCE, tick: 'TOK', amount: '5' }]
        });
    });

    it('parses every format 1 amount and destination pair', function () {
        const pending = makeDb().pendingLegs(Object.assign(row(), {
            data: 'SEND|1|TOK|5|firstAddress|2.5|secondAddress|memo'
        }));
        expect(pending.credits).to.deep.equal([
            { address: 'firstAddress', tick: 'TOK', amount: '5' },
            { address: 'secondAddress', tick: 'TOK', amount: '2.5' }
        ]);
        expect(pending.debits).to.deep.equal([
            { address: SOURCE, tick: 'TOK', amount: '5' },
            { address: SOURCE, tick: 'TOK', amount: '2.5' }
        ]);
    });

    it('preserves a compact destination for request-level bulk resolution', function () {
        expect(makeDb().pendingLegs(row(HASH, '^42')).credits[0].address).to.equal('^42');
    });

    it('returns empty effects for non-SEND and malformed rows', function () {
        const db = makeDb();
        expect(db.pendingLegs(Object.assign(row(), { action: 'MINT', data: 'MINT|0|TOK|5' })))
            .to.deep.equal({ credits: [], debits: [] });
        expect(db.pendingLegs(Object.assign(row(), { data: 'SEND|1|TOK|not-an-amount|dest' })))
            .to.deep.equal({ credits: [], debits: [] });
    });
});

function registerLaterStateCases() {
    it('uses an exact decoder transaction read when the confirmed window is full', async function () {
        const db = makeDb();
        db.getDecoderConfirmedPending.resolves({
            rows: Array.from({ length: 500 }, (_, index) => row(String(index).padStart(64, '0'))),
            saturated: true,
            last_block: 100,
            decoder_tip: 101
        });
        db.getDecoderConfirmedTransaction = sinon.stub().resolves(row());

        const [state] = await db.getTxState(config());

        expect(state).to.include({ state: 'confirmed_indexing', tx_hash: HASH });
        sinon.assert.calledOnceWithExactly(db.getDecoderConfirmedTransaction, config(), HASH);
        sinon.assert.notCalled(db.getDecoderMempoolTransaction);
    });

    it('returns dropped after a transaction previously seen waiting disappears', async function () {
        const db = makeDb();
        db.getDecoderMempoolTransaction.onFirstCall().resolves({
            tx_hash: HASH, source: SOURCE, data: `SEND|0|TOK|5|${DEST}`, first_seen: 1799999999
        });
        const [waiting] = await db.getTxState(config());
        const [dropped] = await db.getTxState(config());

        expect(waiting.state).to.equal('unconfirmed');
        expect(dropped.state).to.equal('dropped');
    });

    it('returns unknown with a complete null-shaped body', async function () {
        const [state] = await makeDb().getTxState(config());
        expect(state).to.include({ state: 'unknown', block_index: null, block_time: null, source: null });
        expect(state.pending).to.deep.equal({ credits: [], debits: [] });
        expect(COMPONENT_SCHEMAS.TxState.properties.block_index.type).to.include('null');
    });

    it('finds a decoder-gap hash that the existing indexed transaction read misses', async function () {
        const db = makeDb();
        db.getDecoderConfirmedPending.resolves({ rows: [row()], last_block: 100, decoder_tip: 100 });
        db.getTransactionData = sinon.stub().resolves(null);
        db.getActionSummaryData = sinon.stub().callsFake(async (_cfg, actions) => actions);
        const [existing] = await db.getTransaction(config());
        const [state] = await db.getTxState(config());
        expect(existing).not.to.have.property('tx_hash');
        expect(state).to.include({ tx_hash: HASH, state: 'confirmed_indexing' });
    });

    it('matches an address resolved only by the decoder bulk lookup', async function () {
        const db = makeDb();
        db.getExactAddressId.resolves(null);
        db.getDecoderConfirmedPending.resolves({ rows: [row(HASH, '^42')], last_block: 100, decoder_tip: 100 });
        const [pending] = await db.getPending(config(DEST, 'address'));
        expect(pending.total).to.equal(1);
        expect(pending.data[0].pending.credits[0].address).to.equal(DEST);
    });
}

describe('getTxState resolution', function () {
    it('prefers indexed over confirmed and mempool matches', async function () {
        const db = makeDb();
        db.doQuery.resolves([row()]);
        db.getDecoderConfirmedPending.resolves({ rows: [row()], last_block: 100, decoder_tip: 100 });
        db.getDecoderMempoolFeed.resolves({ rows: [row()], read_ok_at: Date.now() });
        const [state] = await db.getTxState(config());
        expect(state.state).to.equal('indexed');
        sinon.assert.notCalled(db.getDecoderMempoolFeed);
    });

    it('returns confirmed_indexing before consulting mempool', async function () {
        const db = makeDb();
        db.getDecoderConfirmedPending.resolves({ rows: [row(HASH, '^42')], last_block: 100, decoder_tip: 100 });
        const [state] = await db.getTxState(config());
        expect(state).to.include({ state: 'confirmed_indexing', block_index: '101' });
        expect(state.indexer).to.include({ last_block: '100', decoder_tip: '100' });
        expect(state.pending.credits[0].address).to.equal(DEST);
        sinon.assert.calledOnce(db.getDecoderAddressesByIds);
        sinon.assert.notCalled(db.getDecoderMempoolFeed);
    });

    it('returns unconfirmed with first_seen from a direct hash lookup beyond the list window', async function () {
        const db = makeDb();
        db.getDecoderMempoolTransaction.resolves({
            tx_hash: HASH, source: SOURCE, data: `SEND|0|TOK|5|${DEST}`, first_seen: 1799999999
        });
        const [state] = await db.getTxState(config());
        expect(state).to.include({ state: 'unconfirmed', first_seen: 1799999999, block_index: null });
        sinon.assert.calledOnceWithExactly(db.getDecoderMempoolTransaction, config(), HASH);
        sinon.assert.notCalled(db.getDecoderMempoolFeed);
    });

    registerLaterStateCases();
});

describe('confirmed pending bounded reads', function () {
    for(const count of [1, 50]){
        it(`keeps tx_state reads fixed with ${count} confirmed rows`, async function () {
            const db = makeDb();
            const rows = Array.from({ length: count }, (_, i) => row(i === count - 1 ? HASH : OTHER_HASH, '^42'));
            db.getDecoderConfirmedPending.resolves({ rows, last_block: 100, decoder_tip: 100 });
            await db.getTxState(config());
            expect(db.doQuery.callCount).to.equal(1);
            expect(db.getDecoderConfirmedPending.callCount).to.equal(1);
            expect(db.getDecoderAddressesByIds.callCount).to.equal(1);
        });

        it(`keeps address pending reads fixed with ${count} confirmed rows`, async function () {
            const db = makeDb();
            const rows = Array.from({ length: count }, (_, i) => row(String(i).padStart(64, '0'), '^42'));
            db.getDecoderConfirmedPending.resolves({ rows, last_block: 100, decoder_tip: 100 });
            const [pending] = await db.getPending(config(DEST, 'address'));
            expect(pending.total).to.equal(count);
            expect(db.getDecoderConfirmedPending.callCount).to.equal(1);
            expect(db.getExactAddressId.callCount).to.equal(1);
            expect(db.getDecoderAddressesByIds.callCount).to.equal(1);
        });
    }
});

function registerPagedWaitingCase() {
    it('pages one waiting action per row with exact tab totals', async function () {
        const db = makeDb();
        const self = 'selfAddress';
        const other = 'otherAddress';
        const batch = (index, source = SOURCE) => ({
            tx_hash: String(index).padStart(64, '0'),
            block_index: 101,
            block_time: 1800000000,
            source,
            action: 'SEND',
            data: `SEND|1|TOK|1|${DEST}|2|${DEST}|3|${other}|4|${self}`
        });
        db.getDecoderConfirmedPending.resolves({
            rows: Array.from({ length: 12 }, (_, index) => batch(index, index === 0 ? self : SOURCE)),
            last_block: 100,
            decoder_tip: 101
        });

        const read = async (address, section) => {
            const cfg = config(address, 'address');
            cfg.data.query = { view: 'rows', section };
            cfg.data.sql = { where: { data: '' }, apiOffset: 0, limit: 10 };
            return (await db.getPending(cfg))[0];
        };

        const senderCredits = await read(SOURCE, 'credits');
        expect(senderCredits).to.include({ total: 0 });
        expect(senderCredits.data).to.deep.equal([]);

        const recipientCredits = await read(DEST, 'credits');
        expect(recipientCredits).to.include({ total: 12 });
        expect(recipientCredits.data).to.have.length(10);
        expect(recipientCredits.data[0].pending_counts.credits).to.equal(2);
        expect(recipientCredits.data[0].pending_totals.credits).to.deep.equal([
            { tick: 'TOK', amount: '3' }
        ]);

        const senderDebits = await read(SOURCE, 'debits');
        expect(senderDebits).to.include({ total: 11 });
        expect(senderDebits.data).to.have.length(10);
        expect(senderDebits.data[0].pending_counts.debits).to.equal(4);
        expect(senderDebits.data[0].pending_totals.debits).to.deep.equal([
            { tick: 'TOK', amount: '10' }
        ]);

        const selfCredits = await read(self, 'credits');
        const selfDebits = await read(self, 'debits');
        expect(selfCredits.total).to.equal(12);
        expect(selfDebits.total).to.equal(1);
        expect(selfCredits.data[0].pending_totals.credits).to.deep.equal([
            { tick: 'TOK', amount: '4' }
        ]);
        expect(selfDebits.data[0].pending_totals.debits).to.deep.equal([
            { tick: 'TOK', amount: '10' }
        ]);
    });
}

describe('address pending across both decoder stages', function () {
    for(const stage of ['unconfirmed', 'confirmed_indexing']){
        it(`summarizes 246 ${stage} SEND rows for sender and recipient`, async function () {
            const db = makeDb();
            const rows = Array.from({ length: 246 }, (_, i) => row(
                String(i).padStart(64, '0'), DEST
            ));
            if(stage === 'confirmed_indexing'){
                db.getDecoderConfirmedPending.resolves({ rows, last_block: 100, decoder_tip: 101 });
            } else {
                db.getDecoderMempoolFeed.resolves({
                    rows: rows.map(item => ({
                        tx_hash: item.tx_hash, source: item.source,
                        data: item.data, first_seen: 1799999999
                    })),
                    read_ok_at: Date.now()
                });
            }

            for(const address of [SOURCE, DEST]){
                db.getExactAddressId.resetHistory();
                const cfg = config(address, 'address');
                cfg.data.query.view = 'summary';
                const [pending] = await db.getPending(cfg);
                expect(pending.data).to.deep.equal([]);
                expect(pending.total).to.equal(246);
                expect(pending.totals).to.deep.equal([{
                    tick: 'TOK',
                    credit: address === DEST ? '1230' : '0',
                    debit: address === SOURCE ? '1230' : '0'
                }]);
            }
        });
    }

    registerPagedWaitingCase();
});
