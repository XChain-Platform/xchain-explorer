// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const proxyquire = require('proxyquire');
const { cachedPageRead } = require('../../../../../src/db/query_sql/page_reads/cache.js');
const { READ_DEADLINE } = require('../../../../../src/db/query_sql/page_reads/reader.js');
const { pagingWindow } = require('../../../../../src/explorer/paging/window.js');
const { collectPage } = proxyquire('../../../../../src/explorer/paging/page.js', {
    './explorer_row.js': { explorerRow: (util, row) => row }
});

function config(method = 'getDispensers', search = 'pay', coin = 'BTC'){
    return { coin, type: 'explorer', data: { method, search, type: 'address', query: {} } };
}

function database(){
    return { resultCacheGeneration: async () => 'tip', getMaxBlockIndex: async () => 50,
        getMaxBlockTime: async () => 1000, getMaxMethodResults: () => 100 };
}

describe('dispenser last page cache restoration', function(){
    it('returns seven rows on first, simultaneous and repeated last-page requests', async () => {
        const db = database();
        const configs = Array.from({ length: 3 }, () => {
            const cfg = config();
            cfg.data.query = { action: 'last', start: 30, length: 10, total: 37 };
            return cfg;
        });
        const rows = Array.from({ length: 7 }, (_, id) => ({ id }));
        const read = sinon.stub().callsFake(async () => {
            configs[0].data.offset = { start: 30, action: 'last' };
            configs[0].data.sql = { order: 'ASC' };
            return [rows, 37];
        });
        const results = await Promise.all(configs.slice(0, 2).map((cfg) => cachedPageRead(db, cfg, read)));
        const util = { isInteger: Number.isInteger, isNull: (value) => value == null,
            bcadd: (a, b) => Number(a) + Number(b), bcsub: (a, b) => Number(a) - Number(b) };
        expect(collectPage(util, configs[0], results[0][0], 37, pagingWindow(util, db, configs[0]))).to.deep.equal(rows);
        configs[0].data.offset.start = 99;
        configs[0].data.sql.order = 'DESC';
        results.push(await cachedPageRead(db, configs[2], read));
        for(const idx of [1, 2]){
            const cfg = configs[idx];
            expect(collectPage(util, cfg, results[idx][0], 37, pagingWindow(util, db, cfg))).to.deep.equal(rows);
            expect(cfg.data.sql.order).to.equal('ASC');
        }
        expect(results[0][0]).to.deep.equal(rows);
        expect(read.callCount).to.equal(1);
    });
});

describe('page cache scope', function(){
    for(const method of ['getAddress', 'getAction', 'getBalances']){
        it('reads fresh state and leaves the original timeout for ' + method, async () => {
            const db = database();
            const read = sinon.stub();
            read.onFirstCall().resolves(['old']);
            read.onSecondCall().resolves(['new']);
            const first = config(method);
            const second = config(method);
            expect(await cachedPageRead(db, first, read)).to.deep.equal(['old']);
            expect(await cachedPageRead(db, second, read)).to.deep.equal(['new']);
            expect(first[READ_DEADLINE]).to.equal(undefined);
            expect(second[READ_DEADLINE]).to.equal(undefined);
            expect(read.firstCall.args[0]).to.equal(db);
        });
    }
});

describe('dispenser answer byte capacity', function(){
    it('evicts older answers across chains once their combined bytes exceed 20 MB', async () => {
        const db = database();
        const read = sinon.stub().resolves([{ text: 'x'.repeat(8 * 1024 * 1024) }]);
        await cachedPageRead(db, config('getDispensers', 'a'), read);
        await cachedPageRead(db, config('getDispensers', 'b', 'LTC'), read);
        await cachedPageRead(db, config('getDispensers', 'c', 'DOGE'), read);
        await cachedPageRead(db, config('getDispensers', 'b', 'LTC'), read);
        expect(read.callCount).to.equal(3);
        await cachedPageRead(db, config('getDispensers', 'a'), read);
        expect(read.callCount).to.equal(4);
    });

    it('returns an oversized answer without keeping it and supports bigint fields', async () => {
        const db = database();
        const read = sinon.stub().resolves([{ text: 'x'.repeat(21 * 1024 * 1024), amount: 1n }]);
        expect((await cachedPageRead(db, config(), read))[0].amount).to.equal(1n);
        await cachedPageRead(db, config(), read);
        expect(read.callCount).to.equal(2);
    });

    it('includes retained SQL and offset metadata in the byte budget', async () => {
        const db = database();
        const read = sinon.stub().callsFake(async () => []);
        for(const search of ['a', 'b', 'a']){
            const cfg = config('getDispensers', search);
            read.callsFake(async () => {
                cfg.data.sql = { text: 'x'.repeat(6 * 1024 * 1024) };
                cfg.data.offset = { text: 'x'.repeat(6 * 1024 * 1024) };
                return [];
            });
            await cachedPageRead(db, cfg, read);
        }
        expect(read.callCount).to.equal(3);
    });
});

describe('failed shared dispenser reads', function(){
    it('retries waiters in order with independent results and the original deadline', async () => {
        const db = database();
        const configs = Array.from({ length: 4 }, (_, id) => ({ ...config(), id }));
        const finishes = [];
        const read = sinon.stub().callsFake(() => new Promise((resolve, reject) => finishes.push({ resolve, reject })));
        const requests = configs.map((cfg) => cachedPageRead(db, cfg, (reader) => {
            if(read.callCount) expect(cfg[READ_DEADLINE]).to.equal(undefined);
            return read(reader).then(() => [cfg.id]);
        }).catch((error) => error.message));
        await new Promise((resolve) => setImmediate(resolve));
        finishes[0].reject(new Error('shared failure'));
        await new Promise((resolve) => setImmediate(resolve));
        expect(read.callCount).to.equal(2);
        finishes[1].reject(new Error('retry failure'));
        await new Promise((resolve) => setImmediate(resolve));
        expect(read.callCount).to.equal(3);
        finishes[2].resolve();
        await new Promise((resolve) => setImmediate(resolve));
        expect(read.callCount).to.equal(4);
        finishes[3].resolve();
        expect(await Promise.all(requests)).to.deep.equal(['shared failure', 'retry failure', [2], [3]]);
        for(const call of read.getCalls().slice(1)) expect(call.args[0]).to.equal(db);
    });

    it('retries a waiter when a shared result arrives after the freshness deadline', async () => {
        const clock = sinon.useFakeTimers({ now: 2000000, toFake: ['Date'] });
        try {
            const db = database();
            const read = sinon.stub().resolves(['retry']);
            read.onFirstCall().callsFake(async () => {
                clock.tick(10000);
                return ['expired'];
            });
            const requests = [config(), config()].map((cfg) =>
                cachedPageRead(db, cfg, read).catch((error) => error.name));
            expect(await Promise.all(requests)).to.deep.equal(['DbQueryError', ['retry']]);
            expect(read.callCount).to.equal(2);
            expect(read.secondCall.args[0]).to.equal(db);
        } finally { clock.restore(); }
    });
});
