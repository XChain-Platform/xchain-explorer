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
const ChangeDetector = require('../../../../src/ws/change_detector.js');

const HASH = 'a'.repeat(64);
const SOURCE = 'sourceAddress';
const DESTINATION = 'destinationAddress';
const DECODER_ROW = {
    tx_hash: HASH, block_index: 101, tx_index: 0, block_time: 1800000000,
    source: SOURCE, action: 'SEND', data: `SEND|0|TOK|5|${DESTINATION}|memo`,
    decoder_tip: 101
};

function requestConfig(){
    return { coin: 'RBTC', type: 'api', data: {
        search: HASH, type: 'tx_hash', query: {}, sql: { where: { data: '' } }
    } };
}

function lifecycleFixture(){
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.decoderDb = { RBTC: 'XChain_BTC_Decoder' };
    db.configInfo = {
        env: {},
        getConfig: sinon.stub().resolves({
            COIN_NETWORKS: { BTC: { regtest: {} } },
            COIN_PREFIXES: { mainnet: '', testnet: 'T', regtest: 'R' }
        })
    };

    let indexerTip = 100;
    let decoderHasTransaction = false;
    db.getMaxBlockIndex = sinon.stub().callsFake(async () => indexerTip);
    db.getDecoderBlockTime = sinon.stub().resolves(1799999999);
    db.getDecoderMempoolFeed = sinon.stub().resolves({ rows: [], read_ok_at: Date.now() });
    db.getTransactionData = sinon.stub().resolves(null);
    db.getActionSummaryData = sinon.stub().callsFake(async (_config, actions) => actions);
    db.doQuery = sinon.stub().callsFake(async (_config, query) => {
        if(!/WHERE it\.hash=\?/.test(query)) return [];
        if(indexerTip < DECODER_ROW.block_index) return [];
        return [DECODER_ROW];
    });
    db.doDecoderQuery = sinon.stub().callsFake(async (_config, query) => {
        if(/LIMIT 200/.test(query))
            return decoderHasTransaction && indexerTip >= DECODER_ROW.block_index ? [DECODER_ROW] : [];
        if(!/LIMIT 500/.test(query)) return [];
        if(!decoderHasTransaction || indexerTip >= DECODER_ROW.block_index)
            return [{ decoder_tip: decoderHasTransaction ? 101 : 100, tx_hash: null }];
        return [DECODER_ROW];
    });

    return {
        db,
        exposeDecoderTransaction(){ decoderHasTransaction = true; },
        advanceIndexer(){ indexerTip = 101; }
    };
}

describe('confirmed pending REST and detector lifecycle', function () {
    it('moves one decoder-ahead transaction from confirmed_indexing to indexed', async function () {
        const clock = sinon.useFakeTimers({ now: 1800000000000 });
        const fixture = lifecycleFixture();
        const detector = new ChangeDetector({ db: fixture.db, pollInterval: 999999 });
        detector.trackCoin('RBTC');
        const confirmed = sinon.spy();
        const indexed = sinon.spy();
        detector.on('confirmed_pending', confirmed);
        detector.on('confirmed_indexed', indexed);

        // Seed the transition detector before the decoder replica receives the block.
        await detector.checkConfirmedForCoin('RBTC');

        // The develop-era indexed transaction reader is still a miss at this point.
        const [legacyRead] = await fixture.db.getTransaction(requestConfig());
        expect(legacyRead).not.to.have.property('tx_hash');

        fixture.exposeDecoderTransaction();
        await clock.tickAsync(2100);
        const [confirming] = await fixture.db.getTxState(requestConfig());
        await detector.checkConfirmedForCoin('RBTC');
        expect(confirming).to.include({ tx_hash: HASH, state: 'confirmed_indexing', block_index: '101' });
        expect(confirmed.callCount).to.equal(1);
        expect(confirmed.firstCall.args[1]).to.include({ tx_hash: HASH, block_index: '101' });
        expect(indexed.callCount).to.equal(0);

        fixture.advanceIndexer();
        await clock.tickAsync(2100);
        const [settled] = await fixture.db.getTxState(requestConfig());
        await detector.checkConfirmedForCoin('RBTC');
        expect(settled).to.include({ tx_hash: HASH, state: 'indexed', block_index: '101' });
        expect(confirmed.callCount).to.equal(1);
        expect(indexed.callCount).to.equal(1);
        expect(indexed.firstCall.args[1]).to.include({ tx_hash: HASH, block_index: '101' });
    });
});
