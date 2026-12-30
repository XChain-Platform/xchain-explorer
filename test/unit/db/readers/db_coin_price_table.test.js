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
 * The USD coin price read from the co-located price_snapshots table: its
 * order against the hub, its age limit, its cost and its absence.
 *********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const { expect } = require('chai');
const Utility    = require('../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const MAX_AGE_S = 4500;
const START_S   = 1800000000;
const COINS     = ['BTC', 'LTC', 'DOGE'];
const ENV       = ['HUB_URL', 'PRICE_CACHE_MS', 'EXPLORER_DISPLAY_ONLY'];
const REFUSAL   = { error: 'oracle price for BTC/USD is stale (age 6360s exceeds max 4500s)' };

const round = (coin, price, at, more) => ({ coin_pair: coin + '/USD', price, block_timestamp: BigInt(at),
    round_number: BigInt(Math.floor(at / 600)), status: 'finalized', ...more });
const hubRound = (price, at) => ({ coin_pair: 'BTC/USD', price, block_timestamp: at });

// Order rows by the statement's own ORDER BY terms, so a term it leaves out leaves a tie as it was.
function byStatementOrder(sql){
    const terms = /ORDER BY ([\s\S]+)$/.exec(sql)[1].split(',').map(term => term.trim().split(/\s+/));
    return (a, b) => terms.reduce((sum, [column, way]) =>
        sum || Number(b[column] - a[column]) * (way === 'DESC' ? 1 : -1), 0);
}

// Serve the rows the statement's own pair list, age bound and status select, in its own order.
function makeDb(table){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    for(const coin of COINS)
        db.checkpointDb = { ...db.checkpointDb,
            [coin]: { name: 'hub_mainnet', chain: coin, network: 'mainnet', host: 'db', port: 3306 } };
    table.reads = [];
    db.doQuery = async (config, sql, args) => {
        table.reads.push({ sql, args });
        if(table.error) throw new Error(table.error);
        const since = args[args.length - 1];
        const [, status] = /status\s*=\s*'(\w+)'/.exec(sql) || [];
        return table.rows
            .filter(row => args.includes(row.coin_pair) && Number(row.block_timestamp) >= since)
            .filter(row => !status || row.status === status)
            .sort(byStatementOrder(sql));
    };
    return db;
}

const price = (db, coin = 'BTC') => db.getCoinPriceUsd({ coin });

// Give each test a refusing hub, a current table and a movable clock.
let clock, hub, table;
function freshSources(){
    let saved;
    beforeEach(function () {
        saved = Object.fromEntries(ENV.map(name => [name, process.env[name]]));
        process.env.HUB_URL = 'http://hub.example';
        process.env.PRICE_CACHE_MS = '60000';
        delete process.env.EXPLORER_DISPLAY_ONLY;
        clock = sinon.useFakeTimers({ now: START_S * 1000, toFake: ['Date'] });
        hub = { result: REFUSAL };
        sinon.stub(global, 'fetch').callsFake(async () => ({ ok: true, json: async () => ({ result: hub.result }) }));
        table = { rows: [
            round('BTC', '48000.10000000', START_S - 900),
            round('BTC', '48068.40000000', START_S - 300),
            round('LTC', '39.31000000', START_S - 300),
            round('DOGE', '0.04625570', START_S - 300)
        ] };
    });

    afterEach(function () {
        clock.restore();
        sinon.restore();
        for(const name of ENV)
            if(saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name];
    });
}

describe('Database#getCoinPriceUsd: the price table', function () {
    freshSources();

    it('serves the newest finalized round from the first request while the hub refuses', async function () {
        const db = makeDb(table);
        expect(await price(db)).to.equal('48068.40000000');
        expect(await price(db, 'LTC')).to.equal('39.31000000');
        expect(await price(db, 'DOGE')).to.equal('0.04625570');
        expect(global.fetch.called, 'a current table needs no hub').to.equal(false);
    });

    it('needs no hub endpoint', async function () {
        delete process.env.HUB_URL;
        expect(await price(makeDb(table))).to.equal('48068.40000000');
    });

    it('ignores a round without a positive price', async function () {
        table.rows.push(round('BTC', '0', START_S - 10), round('BTC', null, START_S - 5));
        expect(await price(makeDb(table))).to.equal('48068.40000000');
    });

    it('gives a display-only copy and a full explorer the same price', async function () {
        const full = makeDb(table);
        const seen = [await price(full)];
        process.env.EXPLORER_DISPLAY_ONLY = '1';
        const copyTable = { rows: table.rows };
        seen.push(await price(makeDb(copyTable)));
        expect(seen).to.deep.equal(['48068.40000000', '48068.40000000']);
        expect(copyTable.reads).to.deep.equal(table.reads);
    });
});

describe('Database#getCoinPriceUsd: which round counts', function () {
    freshSources();

    it('never takes a skipped or disputed round', async function () {
        table.rows.unshift(round('BTC', '1.00000000', START_S - 20, { status: 'disputed' }),
            round('BTC', '2.00000000', START_S - 10, { status: 'skipped' }));
        expect(await price(makeDb(table))).to.equal('48068.40000000');
        table.rows = table.rows.filter(row => row.status !== 'finalized');
        expect(await price(makeDb(table)), 'no finalized round at all').to.equal(null);
    });

    it('takes the higher round when two rounds carry the same time', async function () {
        const tied = [round('BTC', '47000.00000000', START_S - 60, { round_number: 10n }),
            round('BTC', '48000.00000000', START_S - 60, { round_number: 11n })];
        for(const rows of [tied, [...tied].reverse()])
            expect(await price(makeDb({ rows }))).to.equal('48000.00000000');
    });

    it('skips a round dated further ahead than clock drift explains', async function () {
        table.rows.push(round('BTC', '3.00000000', START_S + 121));
        expect(await price(makeDb(table))).to.equal('48068.40000000');
        table.rows.push(round('BTC', '48100.00000000', START_S + 120));
        expect(await price(makeDb(table)), 'at the tolerance').to.equal('48100.00000000');
    });

    it('skips a price that is not a finite number', async function () {
        table.rows.push(round('BTC', 'Infinity', START_S - 10), round('BTC', '1e999', START_S - 5));
        expect(await price(makeDb(table))).to.equal('48068.40000000');
    });
});

describe('Database#getCoinPriceUsd: the round time of a hub price', function () {
    freshSources();
    beforeEach(function () { table.rows = []; });

    it('serves a kept price up to the age limit and not past it, inside its cache lifetime', async function () {
        const db = makeDb(table);
        hub.result = hubRound('47995.60000000', START_S - MAX_AGE_S + 10);
        expect(await price(db)).to.equal('47995.60000000');
        hub.result = REFUSAL;
        clock.tick(10000);
        expect(await price(db), 'at the limit').to.equal('47995.60000000');
        clock.tick(1000);
        expect(await price(db), 'one second past it').to.equal(null);
    });

    it('takes a fresh answer at the age limit and not past it', async function () {
        hub.result = hubRound('47995.60000000', START_S - MAX_AGE_S);
        expect(await price(makeDb(table))).to.equal('47995.60000000');
        hub.result = hubRound('47995.60000000', START_S - MAX_AGE_S - 1);
        expect(await price(makeDb(table))).to.equal(null);
    });

    it('takes no price from an answer without a usable round time', async function () {
        for(const at of [undefined, null, 0, '', 'soon', START_S + 121, START_S * 1000]){
            hub.result = hubRound('47995.60000000', at);
            expect(await price(makeDb(table)), String(at)).to.equal(null);
        }
    });

    it('keeps a price that is still current when the next answer has no round time', async function () {
        const db = makeDb(table);
        hub.result = hubRound('47995.60000000', START_S - 600);
        await price(db);
        hub.result = hubRound('5.00000000', undefined);
        clock.tick(60000);
        expect(await price(db)).to.equal('47995.60000000');
    });
});

describe('Database#getCoinPriceUsd: the age limit', function () {
    freshSources();

    it('drops the price once its round passes the age limit and the hub refuses', async function () {
        const db = makeDb(table);
        expect(await price(db)).to.equal('48068.40000000');
        clock.tick((MAX_AGE_S - 300) * 1000);
        expect(await price(db), 'at the limit').to.equal('48068.40000000');
        clock.tick(61000);
        expect(await price(db), 'past the limit').to.equal(null);
    });

    it('asks the hub when the table is stale, and drops its answer at the same limit', async function () {
        table.rows = [round('BTC', '1.00000000', START_S - MAX_AGE_S - 1)];
        hub.result = { coin_pair: 'BTC/USD', price: '47995.60000000', block_timestamp: START_S - 600 };
        const db = makeDb(table);
        expect(await price(db)).to.equal('47995.60000000');
        hub.result = REFUSAL;
        clock.tick(3600 * 1000);
        expect(await price(db), 'hub refuses later, round still current').to.equal('47995.60000000');
        clock.tick(600 * 1000);
        expect(await price(db), 'hub refuses later, round too old').to.equal(null);
    });

    it('returns to the table when it is current again', async function () {
        const rows = table.rows;
        table.rows = [];
        const db = makeDb(table);
        expect(await price(db)).to.equal(null);
        table.rows = rows;
        clock.tick(60000);
        expect(await price(db)).to.equal('48068.40000000');
    });
});

describe('Database#getCoinPriceUsd: no price and the cost of a refresh', function () {
    freshSources();

    it('leaves the price out of the network response when the table and the hub have none', async function () {
        table.rows = [];
        const db = makeDb(table);
        for(const name of ['getMaxBlockIndex', 'getMaxBlockTime', 'getDecoderMempoolCount', 'getNodeMempoolCount'])
            sinon.stub(db, name).resolves(1);
        sinon.stub(db, 'getFeeEstimate').resolves({ low: 1, medium: 2, high: 3 });
        sinon.stub(db, 'getActionTotals').resolves({});
        const [missing] = await db.getNetwork(makeConfig({ coin: 'BTC' }));
        expect(missing.coin.price).to.deep.equal({ btc: '1.00000000' });
        table.rows = [round('BTC', '48068.40000000', START_S)];
        clock.tick(60000);
        const [known] = await db.getNetwork(makeConfig({ coin: 'BTC' }));
        expect(known.coin.price).to.deep.equal({ btc: '1.00000000', usd: '48068.40000000' });
    });

    it('reads once per refresh for all coins and requests, from price_snapshots alone', async function () {
        for(const requests of [2, 200]){
            const db = makeDb(table);
            const all = () => Promise.all(Array.from({ length: requests }, (_, i) => price(db, COINS[i % 3])));
            await all();
            await all();
            expect(table.reads, requests + ' requests').to.have.length(1);
            clock.tick(60000);
            await all();
            expect(table.reads, 'after one refresh').to.have.length(2);
        }
        expect(table.reads[0].sql).to.match(/FROM `hub_mainnet`\.price_snapshots\s/);
        expect(table.reads[0].sql).to.not.match(/JOIN|information_schema/i);
        expect(table.reads[0].args.slice(0, 3)).to.deep.equal(['BTC/USD', 'LTC/USD', 'DOGE/USD']);
    });

    it('reads nothing for a testnet or regtest coin', async function () {
        const db = makeDb(table);
        expect(await price(db, 'TBTC')).to.equal(null);
        expect(await price(db, 'RDOGE')).to.equal(null);
        expect(table.reads).to.have.length(0);
    });
});

describe('Database#getCoinPriceUsd: a failed table read', function () {
    freshSources();

    it('falls back to the hub when the read fails, without repeating it per request', async function () {
        table.error = 'SELECT command denied';
        hub.result = { coin_pair: 'BTC/USD', price: '47995.60000000', block_timestamp: START_S - 600 };
        const warn = sinon.stub(console, 'warn');
        const db = makeDb(table);
        const seen = [await price(db), await price(db)];
        warn.restore();
        expect(seen).to.deep.equal(['47995.60000000', '47995.60000000']);
        expect(table.reads).to.have.length(1);
    });

    it('keeps the last rounds through a failed read, up to the age limit', async function () {
        const db = makeDb(table);
        await price(db);
        table.error = 'connection lost';
        sinon.stub(console, 'warn');
        clock.tick(60000);
        expect(await price(db)).to.equal('48068.40000000');
        clock.tick(MAX_AGE_S * 1000);
        expect(await price(db)).to.equal(null);
    });
});
