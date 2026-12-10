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
 * /status query concurrency and whole-result cache tests.
 */

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const DecoderConnector = require('../../../../src/connectors/decoder.js');
const statusReaders = require('../../../../src/db/readers/entities/status.js');

function statusConfig(){
    return {
        COIN_SUPPORTED: { BTC: 'Bitcoin', RBTC: 'Bitcoin regtest' },
        COIN_AVAILABLE: { BTC: 'Bitcoin', RBTC: 'Bitcoin regtest' },
        COIN_PREFIXES:  { mainnet: '', regtest: 'R' },
        COIN_NETWORKS:  { BTC: ['mainnet', 'regtest'] }
    };
}

function makeStatusDb(){
    let statementCount = 0;
    let tip = 100;
    const db = {
        configInfo: {
            env: {},
            getConfig: async () => statusConfig(),
            getHubConfigFetchedAt: () => null
        },
        pools: { BTC: { pool: {} }, RBTC: { pool: {} } },
        decoderApiUrl: {},
        isTipStale: () => false
    };
    const query = async (kind) => {
        if(kind === 'max-time') return Math.floor(Date.now() / 1000);
        if(kind === 'halt') return false;
        return tip;
    };
    db.doQuery = async (...args) => { statementCount++; return query(...args); };
    db.getMaxBlockIndex = function ({ coin }) { return this.doQuery('max-index', coin); };
    db.getMaxBlockTime = function ({ coin }) { return this.doQuery('max-time', coin); };
    db.getDecoderTip = function ({ coin }) { return this.doQuery('decoder-tip', coin); };
    db.getReplicaHaltStatus = function (coin) { return this.doQuery('halt', coin); };
    db.getDecoderBlockTime = function ({ coin }) { return this.doQuery('next-time', coin); };
    return {
        db,
        countStatements: () => statementCount,
        setTip: (value) => { tip = value; }
    };
}

function deferred(){
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

describe('getStatus route read budget', function () {
    afterEach(() => { sinon.restore(); });

    it('keeps statement count fixed across 5 and 50 simultaneous route reads', async function () {
        sinon.stub(DecoderConnector.prototype, 'health').resolves({ status: 'healthy' });
        const counts = [];
        for (const reads of [5, 50]) {
            const { db, countStatements } = makeStatusDb();
            await Promise.all(Array.from({ length: reads }, () => statusReaders.getStatus.call(db, {})));
            counts.push(countStatements());
        }
        expect(counts[0], 'cold status statement count').to.equal(8);
        expect(counts[1], 'statement count grew with route reads').to.equal(counts[0]);
    });

    it('serves the completed report for two seconds and refreshes after expiry', async function () {
        const clock = sinon.useFakeTimers({ now: 1800000000000, toFake: ['Date'] });
        const { db, countStatements, setTip } = makeStatusDb();
        const first = await statusReaders.getStatus.call(db, {});
        setTip(101);
        const cached = await statusReaders.getStatus.call(db, {});
        expect(cached).to.equal(first);
        expect(cached[0].last_block.BTC).to.equal(100);
        expect(countStatements()).to.equal(8);
        clock.tick(2001);
        const refreshed = await statusReaders.getStatus.call(db, {});
        expect(refreshed[0].last_block.BTC).to.equal(101);
        expect(countStatements()).to.equal(16);
    });
});

describe('getStatus dependency concurrency', function () {
    afterEach(() => { sinon.restore(); });

    it('starts every independent coin statement and decoder read together', async function () {
        const { db } = makeStatusDb();
        const pending = [];
        db.decoderApiUrl = { BTC: 'http://btc.invalid', RBTC: 'http://rbtc.invalid' };
        db.doQuery = function (kind, coin) {
            const gate = deferred();
            pending.push({ kind, coin, gate });
            return gate.promise;
        };
        const healthGates = [];
        sinon.stub(DecoderConnector.prototype, 'health').callsFake(() => {
            const gate = deferred();
            healthGates.push(gate);
            return gate.promise;
        });
        const result = statusReaders.getStatus.call(db, {});
        await new Promise((resolve) => setImmediate(resolve));
        const kinds = pending.map(({ kind }) => kind).sort();
        expect(kinds).to.deep.equal([
            'decoder-tip', 'decoder-tip', 'halt', 'halt',
            'max-index', 'max-index', 'max-time', 'max-time'
        ]);
        expect(healthGates).to.have.lengthOf(2);
        for (const { kind, gate } of pending) {
            gate.resolve(kind === 'max-time' ? Math.floor(Date.now() / 1000) : (kind === 'halt' ? false : 100));
        }
        for (const gate of healthGates) gate.resolve({ status: 'healthy', chainTipBlock: 100, lag_blocks: 0 });
        const [data] = await result;
        expect(data.last_block).to.deep.equal({ BTC: 100, RBTC: 100 });
    });
});
