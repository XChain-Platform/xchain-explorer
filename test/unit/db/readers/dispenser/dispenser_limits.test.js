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
 * XChain Explorer - payment limits, expiration and the open filter of the
 * dispenser list, run against real tables.
 *
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const express = require('express');
const request = require('supertest');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { openDispenserChain, TIP_TIME } = require('../../../../helpers/dispenser_chain_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const XChainExplorer = proxyquire('../../../../../src/XChainExplorer.js', { './db/index.js': Database });

const FREE = { blocked_by: null, changing: false, buyers: [] };

let chain, db, statements;

function setup() {
    chain = openDispenserChain();
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
    statements = [];
    db.resultCacheGeneration = async () => null;
    db.oracleMirrorSource = (config, table) => ({ table });
    db.attachActionDetailSupplements = async () => {};
    db.doQuery = async (config, sql, args) => {
        statements.push(sql);
        return chain.query(sql, args);
    };
}

function listConfig(query = {}, type = 'address', search = 'pay') {
    return makeConfig({ coin: 'BTC', data: { method: 'getDispensers', type, search, query } });
}

async function listed(query, type, search) {
    const [rows, total] = await db.getData(listConfig(query, type, search));
    return { rows, total, byIndex: new Map(rows.map((row) => [Number(row.action_index), row])) };
}

// The limits of one dispenser as the list and its own page serve them.
async function limitsOf(index) {
    const row = (await listed()).byIndex.get(index);
    const detail = await db.getActionData(makeConfig({ coin: 'BTC' }), index);
    expect(detail.state.payment_limits).to.deep.equal(row.payment_limits);
    expect(detail.state.expiration).to.equal(row.current_expiration);
    return row.payment_limits;
}

describe('payment limits of a dispenser', function () {
    beforeEach(setup);

    it('finds none without lists, and none in a list that is empty or was refused', async () => {
        chain.token('GOODS', { allow: chain.list([]), block: chain.list(['pay'], { verdict: 'invalid: LIST' }) });
        const index = chain.dispenser({ allow: 0, block: 0 });
        expect(await limitsOf(index)).to.deep.equal(FREE);
    });

    it('names the list that refuses the payment address, for the token sold, the token paid and the dispenser', async () => {
        chain.token('GOODS', { allow: chain.list(['buyer']) });
        chain.token('PAID', { block: chain.list(['pay', 'other']) });
        chain.token('PLAIN');
        const cases = [
            [chain.dispenser(), 'give_tick'],
            [chain.dispenser({ give: 'PLAIN', get: 'PAID' }), 'get_tick'],
            [chain.dispenser({ give: 'PLAIN', allow: chain.list(['buyer']) }), 'dispenser'],
            [chain.dispenser({ give: 'PLAIN', block: chain.list(['pay']) }), 'dispenser']
        ];
        for (const [index, by] of cases)
            expect(await limitsOf(index)).to.deep.equal({ blocked_by: by, changing: false, buyers: [by] });
    });

    it('says whose lists can refuse a buyer when the payment address passes', async () => {
        chain.token('GOODS', { allow: chain.list(['pay', 'buyer']) });
        chain.token('PAID', { block: chain.list(['other']) });
        const index = chain.dispenser({ get: 'PAID', allow: chain.list(['pay']) });
        expect(await limitsOf(index))
            .to.deep.equal({ blocked_by: null, changing: false, buyers: ['get_tick', 'give_tick', 'dispenser'] });
    });

    it('reads the newest valid edit of a list and every member of a union list', async () => {
        const first = chain.list(['pay']);
        chain.list(['buyer'], { edits: first });
        chain.list(['pay'], { edits: first, verdict: 'invalid: LIST' });
        chain.token('GOODS', { allow: first });
        expect((await limitsOf(chain.dispenser())).blocked_by).to.equal('give_tick');

        const member = chain.list(['nobody']);
        chain.list(['pay'], { edits: member });
        chain.token('UNION', { allow: chain.list([first, member]) });
        expect(await limitsOf(chain.dispenser({ give: 'UNION' })))
            .to.deep.equal({ blocked_by: null, changing: false, buyers: ['give_tick'] });
    });

});

describe('payment limits of a dispenser', function () {
    beforeEach(setup);

    it('treats a list of tokens as one no address is on', async () => {
        chain.token('GOODS');
        const ticks = chain.list(['GOODS'], { type: 1 });
        expect((await limitsOf(chain.dispenser({ allow: ticks }))).blocked_by).to.equal('dispenser');
        expect((await limitsOf(chain.dispenser({ block: ticks }))).blocked_by).to.equal(null);
    });

    it('applies a list edit after the delay and marks one that is still waiting', async () => {
        chain.token('GOODS');
        const closed = chain.list(['buyer']);
        const old = chain.dispenser();
        chain.edit(old, { allow: closed, age: 10 });
        expect((await limitsOf(old)).blocked_by).to.equal('dispenser');

        const fresh = chain.dispenser();
        chain.edit(fresh, { allow: closed, age: 1 });
        expect(await limitsOf(fresh)).to.deep.equal({ blocked_by: null, changing: true, buyers: ['dispenser'] });

        const freed = chain.dispenser({ allow: closed });
        chain.edit(freed, { allow: 0, age: 10 });
        expect(await limitsOf(freed)).to.deep.equal(FREE);
    });

    it('leaves the answer open when a token or a list cannot be read', async () => {
        expect(await limitsOf(chain.dispenser({ give: 'UNKNOWN' }))).to.equal(null);
        chain.token('GOODS');
        expect(await limitsOf(chain.dispenser({ get: 'UNKNOWN' }))).to.equal(null);
        const member = chain.list(['pay'], { verdict: 'invalid: LIST' });
        expect(await limitsOf(chain.dispenser({ allow: chain.list([member]) }))).to.equal(null);
        chain.token('TWICE');
        chain.token('TWICE', { allow: chain.list(['buyer']) });
        expect(await limitsOf(chain.dispenser({ give: 'TWICE' }))).to.equal(null);
    });

    it('knows an ownership the dispenser no longer holds', async () => {
        const held = chain.dispenser({ give: 'HELD', ownership: 1, amount: null, escrow: null });
        chain.token('HELD', { escrow: held });
        const lost = chain.dispenser({ give: 'LOST', ownership: 1, amount: null, escrow: null });
        chain.token('LOST');
        expect(await limitsOf(held)).to.deep.equal(FREE);
        expect((await limitsOf(lost)).blocked_by).to.equal('ownership');
    });
});

describe('dispenser list of an address', function () {
    beforeEach(setup);

    it('serves the expiration in force, edits included', async () => {
        chain.token('GOODS');
        const index = chain.dispenser({ expiration: TIP_TIME + 5 });
        chain.edit(index, { expiration: TIP_TIME + 900, age: 1 });
        chain.edit(index, { expiration: TIP_TIME + 999, age: 1, verdict: 'invalid: EXPIRATION' });
        const never = chain.dispenser({ expiration: null });
        const { byIndex } = await listed();
        expect(byIndex.get(index).current_expiration).to.equal(TIP_TIME + 900);
        expect(byIndex.get(never).current_expiration).to.equal(null);
    });

    it('returns only dispensers that take payments with open=1, oldest first and counted alike', async () => {
        chain.token('GOODS');
        const old = chain.dispenser();
        for (let count = 0; count < 120; count += 1) chain.lifecycle(chain.dispenser(), 'expired');
        const waiting = chain.dispenser();
        chain.lifecycle(waiting, 'cancelling');
        chain.dispenser({ verdict: 'invalid: GIVE_TICK', lifecycle: 'invalid' });

        const all = await listed({ limit: '100' });
        expect(all.total).to.equal(123);
        expect(all.byIndex.has(old)).to.equal(false);
        const open = await listed({ open: '1', limit: '100', sortorder: 'asc' });
        expect(open.total).to.equal(2);
        expect([...open.byIndex.keys()]).to.deep.equal([old, waiting]);
        expect((await listed({ open: '0' })).total).to.equal(123);
    });

    it('answers open=1 over HTTP and keeps its cached answers apart from the whole list', async () => {
        const pay = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
        chain.token('GOODS');
        for (const lifecycle of ['open', 'cancelled', 'cancelling']) chain.dispenser({ pay, give: 'GOODS', lifecycle });
        const app = express();
        const explorer = new XChainExplorer(app, createConfigInfoStub());
        Object.assign(explorer.db, {
            pools: { BTC: { config: { database: 'indexer' }, pool: {} } },
            resultCacheGeneration: async () => 'tip',
            oracleMirrorSource: db.oracleMirrorSource,
            doQuery: db.doQuery
        });
        const totals = [];
        for (const query of ['', '?open=1', '', '?open=1']) {
            const { body } = await request(app).get('/BTC/api/dispensers/' + pay + '/address' + query).expect(200);
            totals.push([body.total, body.data.length]);
        }
        expect(totals).to.deep.equal([[3, 3], [2, 2], [3, 3], [2, 2]]);
        await request(app).get('/BTC/api/dispensers/' + pay + '/address?open=yes').expect(400);
    });

});

describe('dispenser list of an address', function () {
    beforeEach(setup);

    it('refuses a filter it cannot apply', async () => {
        chain.token('GOODS');
        chain.dispenser();
        for (const args of [[{ open: 'yes' }], [{ open: '1' }, 'token', 'GOODS']]) {
            const error = await listed(...args).catch((reason) => reason);
            expect(error.code).to.equal('INVALID_OPEN');
        }
    });

    it('reads 2 and 60 dispensers with lists in the same number of statements', async () => {
        const counts = [];
        for (const size of [2, 60]) {
            setup();
            for (let at = 0; at < size; at += 1) {
                const member = chain.list(['pay', 'buyer' + at]);
                chain.token('T' + at, { allow: chain.list([member]), block: chain.list(['other' + at]) });
                const index = chain.dispenser({ give: 'T' + at, allow: chain.list(['pay']) });
                chain.edit(index, { block: chain.list(['bad' + at]), age: 10 });
            }
            const { rows } = await listed({ open: '1', limit: '100' });
            expect(rows).to.have.length(size);
            expect(rows.every((row) => row.payment_limits.buyers.length === 2)).to.equal(true);
            counts.push(statements.length);
        }
        expect(counts[1]).to.equal(counts[0]);
        expect(counts[0]).to.be.at.most(25);
        expect(statements.filter((sql) => /SELECT MAX\(block_index\) as max_index/.test(sql))).to.have.length(1);
        expect(statements.filter((sql) => /^SELECT block_time FROM blocks ORDER BY/.test(sql))).to.have.length(1);
    });
});

describe('dispenser settlement activation and nested lists', function () {
    beforeEach(setup);

    it('checks ownership holders only from the start block on each chain', async () => {
        const lost = chain.dispenser({ give: 'LOST', ownership: 1, amount: null, escrow: null });
        chain.token('LOST');
        const rows = [{ action_index: lost, status: 'valid', current_status: 'open' }];
        for(const [coin, height] of [['BTC', 982272], ['LTC', 3238988], ['DOGE', 6520420],
            ['TBTC', 169121], ['TLTC', 5206175], ['TDOGE', 68219171]]){
            const cfg = makeConfig({ coin });
            db.getMaxBlockIndex = async () => height - 1;
            expect((await db.getDispenserLimitsBatch(cfg, rows))[lost].limits.blocked_by, coin).to.equal(null);
            db.getMaxBlockIndex = async () => height;
            expect((await db.getDispenserLimitsBatch(cfg, rows))[lost].limits.blocked_by, coin).to.equal('ownership');
        }
    });

    it('follows nested edits and every branch through an invalid parent', async () => {
        const root = chain.list(['pay']);
        const edit = chain.list(['pay'], { edits: root });
        chain.list(['buyer'], { edits: edit });
        chain.token('GOODS', { allow: root });
        const index = chain.dispenser();
        expect((await limitsOf(index)).blocked_by).to.equal('give_tick');
        const invalid = chain.list([], { edits: root, verdict: 'invalid: LIST' });
        chain.list(['pay'], { edits: invalid });
        expect((await limitsOf(index)).blocked_by).to.equal(null);
    });

    it('retains direct-child resolution below the nested-edit activation', async () => {
        const root = chain.list(['pay']);
        const edit = chain.list(['pay'], { edits: root });
        const nested = chain.list(['buyer'], { edits: edit });
        const cfg = makeConfig({ coin: 'TBTC' });
        db.getMaxBlockIndex = async () => 155000;
        expect(await db.getListHeadIndex(cfg, root)).to.equal(edit);
        db.getMaxBlockIndex = async () => 155001;
        expect(await db.getListHeadIndex(cfg, root)).to.equal(nested);
    });

    it('tests the address before the newest status for both page rows and their total', async () => {
        chain.token('GOODS');
        chain.dispenser();
        await listed({ open: '1', limit: '1', page: '1' });
        const filtered = statements.filter((sql) => /dispenser_statuses po/.test(sql));
        expect(filtered.length).to.be.at.least(2);
        for(const sql of filtered){
            expect(sql).to.match(/CASE WHEN \(a1.source_id=\d+ OR \(a1.source_id IS NULL AND t1.source_id=\d+\) OR m.get_address_id=\d+\) THEN/);
            expect(sql).to.match(/SELECT ps.status FROM dispenser_statuses po/);
            expect(sql).to.match(/ORDER BY po.action_index DESC LIMIT 1\s*\) END IN \('open','cancelling'\)/);
            expect(sql).not.to.include('dispenser_statuses pn');
        }
    });
});
