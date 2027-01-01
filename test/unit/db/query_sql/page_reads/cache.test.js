// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { cachedPageRead, TTL_MS, MAX_ENTRIES } = require('../../../../../src/db/query_sql/page_reads/cache.js');

function config(coin = 'BTC', search = 'pay', query = {}){
    return { coin, type: 'api', data: { method: 'getDispensers', type: 'address', search, query, sql: {} },
        readFreshness: { stale: false, tip_block: 1, tip_age_seconds: 0 } };
}

function database(){
    return { _pageReads: new Map(), resultCacheGeneration: async () => 'tip',
        getMaxBlockIndex: sinon.stub().resolves(50), getMaxBlockTime: sinon.stub().resolves(1000) };
}

function setup(){
    const db = database();
    const read = sinon.stub().resolves([[{ current_status: 'open' }], 1]);
    return { db, read, load: (cfg = config()) => cachedPageRead(db, cfg, read) };
}

describe('bounded dispenser page read cache', function(){
    let clock;
    beforeEach(() => { clock = sinon.useFakeTimers({ now: 2000000 }); });
    afterEach(() => clock.restore());

    it('expires at ten seconds and returns closed state after a refresh', async () => {
        const { load, read } = setup();
        await load();
        clock.tick(TTL_MS - 1);
        expect((await load())[0][0].current_status).to.equal('open');
        read.resolves([[{ current_status: 'cancelled' }], 1]);
        clock.tick(1);
        expect((await load())[0][0].current_status).to.equal('cancelled');
        expect(read.callCount).to.equal(2);
    });

    it('keeps chains, addresses, pages and open filters separate', async () => {
        const { load, read } = setup();
        for(const cfg of [config(), config('LTC'), config('TBTC'), config('BTC', 'other'),
            config('BTC', 'pay', { page: 2 }), config('BTC', 'pay', { open: 1 })]) await load(cfg);
        await load();
        expect(read.callCount).to.equal(6);
    });

    it('shares simultaneous equal work and gives every caller private rows and SQL', async () => {
        const { load, read } = setup();
        let finish;
        read.callsFake(async () => new Promise((resolve) => { finish = resolve; }));
        const first = load();
        const second = load();
        await clock.tickAsync(0);
        expect(read.callCount).to.equal(1);
        finish([[{ current_status: 'open' }], 1]);
        const [a, b] = await Promise.all([first, second]);
        a[0][0].current_status = 'changed';
        expect(b[0][0].current_status).to.equal('open');
        expect((await load())[0][0].current_status).to.equal('open');
    });

    it('evicts the oldest request after reaching its fixed size limit', async () => {
        const { db, load, read } = setup();
        for(let at = 0; at <= MAX_ENTRIES; at++) await load(config('BTC', String(at)));
        expect(db._pageReads.size).to.equal(MAX_ENTRIES);
        await load(config('BTC', '0'));
        expect(read.callCount).to.equal(MAX_ENTRIES + 2);
        expect(db._pageReads.size).to.equal(MAX_ENTRIES);
    });
});

describe('dispenser cache observations and failure recovery', function(){
    it('reads each tip field once and preserves the real answer tip on a cache hit', async () => {
        const { db, load, read } = setup();
        read.callsFake(async (reader) => {
            await Promise.all([reader.getMaxBlockTime(config()), reader.getMaxBlockIndex(config()),
                reader.getMaxBlockTime(config()), reader.getMaxBlockIndex(config())]);
            return [[], 0];
        });
        const first = config();
        await load(first);
        db.getMaxBlockTime.resolves(9000);
        db.getMaxBlockIndex.resolves(60);
        const second = config();
        await load(second);
        expect(second.readFreshness).to.deep.equal(first.readFreshness);
        expect(second.readFreshness.tip_block).to.equal(50);
        expect(db.getMaxBlockTime.callCount).to.equal(1);
        expect(db.getMaxBlockIndex.callCount).to.equal(1);
    });

    it('retries failed reads without caching the failure', async () => {
        const { db, load, read } = setup();
        read.onFirstCall().rejects(new Error('unavailable'));
        await load().catch((error) => expect(error.message).to.equal('unavailable'));
        expect(db._pageReads.size).to.equal(0);
        await load();
        expect(read.callCount).to.equal(2);
    });

    it('invalidates a same-height replacement and bypasses stored data after a failed tip probe', async () => {
        const { db, load, read } = setup();
        await load();
        db.resultCacheGeneration = async () => 'replacement';
        await load();
        db.resultCacheGeneration = async () => null;
        await load();
        await load();
        expect(read.callCount).to.equal(4);
    });
});

describe('dispenser cache load time and capacity', function(){
    let clock;
    beforeEach(() => { clock = sinon.useFakeTimers({ now: 2000000 }); });
    afterEach(() => clock.restore());

    it('counts age from the start instead of the end of a slow load', async () => {
        const { load, read } = setup();
        let finish;
        read.onFirstCall().callsFake(() => new Promise((resolve) => { finish = resolve; }));
        const first = load();
        await clock.tickAsync(9000);
        finish([[], 0]);
        await first;
        clock.tick(1000);
        await load();
        expect(read.callCount).to.equal(2);
    });

    it('refuses a late result rather than serving open state older than ten seconds', async () => {
        const { load, read } = setup();
        read.callsFake(async () => {
            await new Promise((resolve) => setTimeout(resolve, TTL_MS));
            return [[{ current_status: 'open' }], 1];
        });
        const done = load().catch((error) => error);
        await clock.tickAsync(TTL_MS);
        expect((await done).name).to.equal('DbQueryError');
    });

    it('keeps equal active work shared when every cache slot is busy', async () => {
        const { db, load, read } = setup();
        const finishes = [];
        read.callsFake(() => new Promise((resolve) => finishes.push(resolve)));
        const requests = Array.from({ length: MAX_ENTRIES }, (_, at) => load(config('BTC', String(at))));
        await clock.tickAsync(0);
        const equal = load(config('BTC', '0'));
        const overflow = await load(config('BTC', 'overflow')).catch((error) => error);
        expect(overflow.name).to.equal('DbQueryError');
        expect(read.callCount).to.equal(MAX_ENTRIES);
        expect(db._pageReads.size).to.equal(MAX_ENTRIES);
        for(const finish of finishes) finish([[], 0]);
        await Promise.all([...requests, equal]);
    });
});
