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
 *
 * The dispensers that take payments at one address: what they accept, who
 * serves a payment, and the list to browse, run over an in-memory chain.
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { mockReq, mockRes } = require('../../../../fixtures/mock-query-args.js');
const { makeExplorer } = require('../../../explorer/routes/explorer_routing.test/support/helpers.js');
const { openDispenserChain } = require('../../../../helpers/dispenser_chain_sqlite.js');
const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

// SQLite knows no index hint and compares a DECIMAL cast as a number already.
const plain = (sql) => sql.replace(/FORCE INDEX \(\w+\)/g, '').replace(/DECIMAL\(65,18\)/g, 'REAL')
    .replace(/CHAR_LENGTH\(/g, 'LENGTH(');

let chain, db, statements;

function setup(){
    if(chain) chain.sqlite.close();
    chain = openDispenserChain();
    chain.sqlite.function('FLOOR', { deterministic: true }, (value) => value === null ? null : Math.floor(value));
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
    db.baseCoin = { BTC: 'BTC' };
    statements = [];
    db.resultCacheGeneration = async () => null;
    db.oracleMirrorSource = (_config, table) => ({ table });
    db.doQuery = async (_config, sql, args) => {
        statements.push({ sql, args: args || [] });
        if(/price_snapshots|oracle_prices/.test(sql)) return [];
        return chain.query(plain(sql), args);
    };
}

const read = (method, query, search = 'pay') => db.getData(makeConfig({ type: 'api', coin: 'BTC',
    data: { method, type: 'paid_at', search, query } }));
const list = async (query, search) => {
    const [rows, total] = await read('getDispensers', { open: '1', ...query }, search);
    return { ids: rows.map((row) => Number(row.action_index)), rows, total };
};
const accepted = async (search) => (await read('getDispensersAccepted', {}, search))[0];

function decimals(name, places){
    chain.token(name);
    chain.run('UPDATE tokens SET decimals=? WHERE tick_id=(SELECT id FROM index_tickers WHERE tick=?)', places, name);
}

describe('dispensers paid at one address', function(){
    beforeEach(setup);
    after(() => { chain.sqlite.close(); chain = null; });

    it('lists the coin first, then tokens by number of dispensers and name, with their precision', async () => {
        for(const [name, places] of [['ZED', 0], ['ABLE', 4], ['MOST', 18]]) decimals(name, places);
        chain.token('ODD');
        for(const get of ['ZED', 'ABLE', 'MOST', 'MOST', 'ODD', null]) chain.dispenser({ get, give: get ? 'GOODS' : 'OTHER' });
        expect(await accepted()).to.deep.equal({ total: 5, sells: 2, data: [
            { tick: null, decimals: 8, dispensers: 1 }, { tick: 'MOST', decimals: 18, dispensers: 2 },
            { tick: 'ABLE', decimals: 4, dispensers: 1 }, { tick: 'ODD', decimals: null, dispensers: 1 },
            { tick: 'ZED', decimals: 0, dispensers: 1 }] });
    });

    it('answers an unknown precision when two records of a token disagree', async () => {
        decimals('TWICE', 2);
        chain.run('INSERT INTO tokens (tick_id, decimals) SELECT id, 5 FROM index_tickers WHERE tick=?', 'TWICE');
        chain.dispenser({ get: 'TWICE' });
        expect((await accepted()).data[0].decimals).to.equal(null);
    });

    it('returns at most 1000 entries beside the true number', async () => {
        for(let at = 0; at < 1004; at += 1) chain.dispenser({ get: 'T' + at });
        const body = await accepted();
        expect(body.data).to.have.length(1000);
        expect(body.total).to.equal(1004);
    });

    it('counts the same dispensers in all three reads', async () => {
        const open = chain.dispenser();
        const cancelling = chain.dispenser();
        chain.lifecycle(cancelling, 'cancelling');
        for(const status of ['cancelled', 'empty', 'expired']) chain.lifecycle(chain.dispenser(), status);
        chain.dispenser({ source: 'pay', pay: 'elsewhere' });
        chain.dispenser({ verdict: 'invalid: GIVE_TICK' });
        chain.dispenser({ coin: 'LTC' });
        expect((await accepted()).data).to.deep.equal([{ tick: null, decimals: 8, dispensers: 2 }]);
        for(const query of [{}, { accepts: 'coin', order: 'oldest' }]){
            const found = await list(query);
            expect(found.ids.sort()).to.deep.equal([open, cancelling].sort());
            expect(found.total).to.equal(2);
        }
        expect(await accepted('nobody')).to.deep.equal({ data: [], total: 0, sells: 0 });
        expect((await list({}, 'nobody')).total).to.equal(0);
    });
});

describe('dispensers paid at one address', function(){
    beforeEach(setup);
    after(() => { chain.sqlite.close(); chain = null; });

    it('serves the oldest first and only what takes exactly the payment', async () => {
        const first = chain.dispenser({ get: 'PAID' });
        const coin = chain.dispenser();
        const second = chain.dispenser({ get: 'PAID' });
        chain.dispenser({ get: 'PAIDMORE' });
        expect((await list({ accepts: 'PAID', order: 'oldest' })).ids).to.deep.equal([first, second]);
        expect((await list({ accepts: 'paid', order: 'newest' })).ids).to.deep.equal([second, first]);
        expect((await list({ accepts: 'coin', order: 'oldest' })).ids).to.deep.equal([coin]);
        expect(await list({ accepts: 'NOSUCH', order: 'oldest' })).to.deep.equal({ ids: [], rows: [], total: 0 });
    });

    it('never takes a token named coin for the coin', async () => {
        const coin = chain.dispenser();
        const token = chain.dispenser({ get: 'coin' });
        expect((await list({ accepts: 'coin' })).ids).to.deep.equal([coin]);
        expect((await list({ accepts: 'COIN' })).ids).to.deep.equal([token]);
    });

    it('finds a token sold by the beginning of its name, wildcards taken literally', async () => {
        const plainName = chain.dispenser({ give: 'Rare.Pepe' });
        const percent = chain.dispenser({ give: 'RA%E' });
        chain.dispenser({ give: 'XRARE' });
        expect((await list({ sells: 'rA', order: 'oldest' })).ids).to.deep.equal([plainName, percent]);
        expect((await list({ sells: 'ra%', order: 'oldest' })).ids).to.deep.equal([percent]);
        expect((await list({ sells: 'r_', order: 'oldest' })).total).to.equal(0);
    });

    it('sorts by price as a number, other currencies last, equal ones oldest first', async () => {
        const ten = chain.dispenser({ price: '10' });
        const dollars = chain.dispenser({ price: null });
        const nine = chain.dispenser({ price: '9' });
        const alsoNine = chain.dispenser({ price: '9.0' });
        expect((await list({ accepts: 'coin', order: 'price' })).ids).to.deep.equal([nine, alsoNine, ten, dollars]);
    });

    it('sorts by whole purchases left after refills and sales, ownership as one', async () => {
        const five = chain.dispenser({ escrow: '5' });
        const owner = chain.dispenser({ ownership: 1, escrow: null, amount: null });
        const big = chain.dispenser({ escrow: '100', amount: '50' });
        const refilled = chain.dispenser({ escrow: '5' });
        chain.run('UPDATE dispenser_edits SET give_escrow=? WHERE action_index=?', '4', chain.edit(refilled));
        const sold = chain.dispenser({ escrow: '9' });
        for(const [amount, status] of [['8', 'valid'], ['1', 'invalid: LIST']])
            chain.run(`INSERT INTO dispenses (action_index, dispenser_action_index, give_amount, status_id)
                VALUES (?, ?, ?, (SELECT id FROM index_statuses WHERE status=?))`, 9000 + Number(amount), sold, amount,
            status === 'valid' ? status : (chain.dispenser({ pay: 'x', verdict: status }), status));
        const found = await list({ order: 'left' });
        expect(found.ids).to.deep.equal([refilled, five, big, owner, sold]);
        expect(found.rows[0].escrow_remaining).to.equal('9');
    });
});

describe('dispensers paid at one address', function(){
    beforeEach(setup);
    after(() => { chain.sqlite.close(); chain = null; });

    it('cuts pages by position and offers a cursor only without a named order', async () => {
        const all = Array.from({ length: 5 }, () => chain.dispenser());
        const page = await list({ order: 'oldest', limit: '2', page: '2' });
        expect(page.ids).to.deep.equal(all.slice(2, 4));
        expect(page.total).to.equal(5);
        const cursor = async (query) => {
            const config = makeConfig({ type: 'api', coin: 'BTC',
                data: { method: 'getDispensers', type: 'paid_at', search: 'pay', query: { open: '1', ...query } } });
            await db.getData(config);
            return config.data.sql.keysetColumn;
        };
        expect(await cursor({ order: 'left' })).to.equal(undefined);
        expect(await cursor({})).to.equal('action_index');
        expect((await list({ before: String(all[2]) })).ids).to.deep.equal([all[1], all[0]]);
    });

    it('serves the same row fields as the list of an address', async () => {
        chain.dispenser();
        const [old] = await db.getData(makeConfig({ type: 'api', coin: 'BTC',
            data: { method: 'getDispensers', type: 'address', search: 'pay', query: { open: '1' } } }));
        expect((await list({ order: 'oldest' })).rows).to.deep.equal(old);
        expect(old[0]).to.include.keys('payment_limits', 'current_expiration', 'escrow_remaining');
    });

    it('binds every value from outside', async () => {
        chain.dispenser({ get: 'PAID' });
        await list({ accepts: "x' OR 1=1", sells: 'q"\\', order: 'oldest' }, "pay'");
        for(const { sql, args } of statements){
            expect(sql).to.not.match(/OR 1=1|q"|pay'/);
            expect((sql.match(/\?/g) || []).length).to.equal(args.length);
        }
    });
});

describe('dispensers paid at one address: caches and answers', function(){
    const ADDRESS = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
    const OTHER = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2';

    beforeEach(setup);
    after(() => { chain.sqlite.close(); chain = null; });

    it('never shares a cached answer or total between different questions', async () => {
        db.resultCacheGeneration = async () => 'tip';
        chain.dispenser({ give: 'RARE' });
        const paid = [chain.dispenser({ get: 'PAID' }), chain.dispenser({ get: 'PAID' })];
        chain.dispenser({ pay: 'second', get: 'PAID' });
        for(let round = 0; round < 2; round += 1){
            expect(await list({ order: 'oldest' })).to.include({ total: 3 });
            expect(await list({ order: 'oldest', accepts: 'coin' })).to.include({ total: 1 });
            expect(await list({ order: 'oldest', accepts: 'PAID' })).to.deep.include({ ids: paid, total: 2 });
            expect((await list({ order: 'newest', accepts: 'PAID' })).ids).to.deep.equal([...paid].reverse());
            expect(await list({ order: 'oldest', sells: 'RA' })).to.include({ total: 1 });
            expect((await accepted()).total).to.equal(2);
            expect((await accepted('second')).total).to.equal(1);
        }
        const before = statements.length;
        await accepted();
        expect(statements.length, 'a repeated question reads nothing').to.equal(before);
    });

    it('answers all three reads over their paths', async () => {
        const ids = [chain.dispenser({ pay: ADDRESS }), chain.dispenser({ pay: ADDRESS }), chain.dispenser({ pay: OTHER })];
        const explorer = makeExplorer();
        explorer.db = db;
        const get = async (path, query) => {
            const res = mockRes();
            await explorer.processRequest(mockReq(path, query), res);
            expect(res._status).to.equal(200);
            return typeof res._body === 'string' ? JSON.parse(res._body) : res._body;
        };
        const body = await get('/BTC/api/dispensers/accepted', { address: ADDRESS });
        expect(body).to.have.all.keys('data', 'total', 'sells', 'runtime');
        expect(body.data).to.deep.equal([{ tick: null, decimals: 8, dispensers: 2 }]);
        const query = { address: ADDRESS, open: '1', accepts: 'coin', limit: '1' };
        const page = await get('/BTC/api/dispensers', { ...query, order: 'oldest' });
        expect(page.data.map((row) => Number(row.action_index))).to.deep.equal([ids[0]]);
        expect(page.total).to.equal(2);
        expect(page).to.not.have.any.keys('next_before', 'next_after');
        const walk = await get('/BTC/api/dispensers', query);
        expect(Number(walk.next_before)).to.equal(ids[1]);
    });
});

describe('dispensers paid at one address: reads per request', function(){
    const READS = {
        accepted: ['getDispensersAccepted', {}],
        payment:  ['getDispensers', { open: '1', accepts: 'TOK1', order: 'oldest', limit: '100' }],
        price:    ['getDispensers', { open: '1', accepts: 'coin', order: 'price', limit: '12' }],
        left:     ['getDispensers', { open: '1', order: 'left', sells: 'g', limit: '12' }]
    };

    async function counted(size, name){
        setup();
        for(let at = 0; at < size; at += 1) chain.dispenser({ get: at % 2 ? 'TOK' + (at % 40) : null, give: 'G' + (at % 30) });
        statements = [];
        await read(...READS[name]);
        return statements;
    }

    for(const name of Object.keys(READS)){
        it(`reads ${name} in the same few statements for 4 and for 400 dispensers`, async () => {
            const small = await counted(4, name);
            const large = await counted(400, name);
            expect(large.length).to.equal(small.length);
            expect(large.length).to.be.at.most(name === 'accepted' ? 6 : 16);
            const walks = large.filter((one) => /FROM dispensers m/.test(one.sql) && !/IN \(\?/.test(one.sql));
            expect(walks).to.have.length(2);
            for(const { sql } of walks) expect(sql).to.include('FORCE INDEX (get_address_id)');
        });
    }
    after(() => { chain.sqlite.close(); chain = null; });
});
