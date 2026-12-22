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
const Utility = require('../../../../src/lib/utility.js');

const HASH = 'a'.repeat(64);
const OTHER_HASH = 'b'.repeat(64);
const SOURCE = 'sourceAddress';
const DEST = 'destinationAddress';

function config(search = HASH, type = 'tx_hash'){
    return { coin: 'RBTC', type: 'api', data: {
        search, type, query: {}, sql: { where: { data: '' } }
    } };
}

function row(hash = HASH, destination = DEST){
    return {
        tx_hash: hash, block_index: 101, block_time: 1800000000,
        source: SOURCE, action: 'SEND', data: `SEND|0|TOK|5|${destination}|memo`
    };
}

function makeDb(){
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.decoderDb = { RBTC: 'XChain_BTC_Decoder' };
    db.configInfo = {
        env: {},
        getConfig: sinon.stub().resolves({
            COIN_NETWORKS: { BTC: { mainnet: {} } },
            COIN_PREFIXES: { mainnet: '', testnet: 'T', regtest: 'R' }
        })
    };
    db.doQuery = sinon.stub().resolves([]);
    db.getDecoderConfirmedPending = sinon.stub().resolves({ rows: [], last_block: 100, decoder_tip: 100 });
    db.getDecoderBlockTime = sinon.stub().resolves(null);
    db.getDecoderMempoolFeed = sinon.stub().resolves({ rows: [], read_ok_at: Date.now() });
    db.getDecoderAddressesByIds = sinon.stub().resolves(new Map([['42', DEST]]));
    db.getExactAddressId = sinon.stub().resolves(42);
    return db;
}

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
        expect(state).to.include({ state: 'confirmed_indexing', block_index: 101 });
        expect(state.pending.credits[0].address).to.equal(DEST);
        sinon.assert.calledOnce(db.getDecoderAddressesByIds);
        sinon.assert.notCalled(db.getDecoderMempoolFeed);
    });

    it('returns unconfirmed with first_seen when only the feed matches', async function () {
        const db = makeDb();
        db.getDecoderMempoolFeed.resolves({ rows: [{
            tx_hash: HASH, source: SOURCE, data: `SEND|0|TOK|5|${DEST}`, first_seen: 1799999999
        }], read_ok_at: Date.now() });
        const [state] = await db.getTxState(config());
        expect(state).to.include({ state: 'unconfirmed', first_seen: 1799999999, block_index: null });
    });

    it('returns unknown with a complete null-shaped body', async function () {
        const [state] = await makeDb().getTxState(config());
        expect(state).to.include({ state: 'unknown', block_index: null, block_time: null, source: null });
        expect(state.pending).to.deep.equal({ credits: [], debits: [] });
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

describe('getDecoderConfirmedPending reader', function () {
    it('uses one capped decoder statement and caches the result per coin', async function () {
        const db = makeDb();
        db.getMaxBlockIndex = sinon.stub().resolves(100);
        db.doDecoderQuery = sinon.stub().resolves([Object.assign(row(), { decoder_tip: 102 })]);
        const first = await Database.prototype.getDecoderConfirmedPending.call(db, config());
        const second = await Database.prototype.getDecoderConfirmedPending.call(db, config());
        expect(first).to.deep.equal(second);
        expect(first).to.include({ last_block: 100, decoder_tip: 102 });
        expect(db.doDecoderQuery.callCount).to.equal(1);
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('LIMIT 500');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('index_transactions');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('index_addresses');
        expect(db.doDecoderQuery.firstCall.args[1]).to.include('blocks');
    });
});
