'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

const FIXTURE = [
    { address_id: 1, address: 'one', amount: '9' },
    { address_id: 2, address: 'ten', amount: '10' },
    { address_id: 3, address: 'half', amount: '0.5' },
    { address_id: 4, address: 'quarter', amount: '0.25' },
    { address_id: 5, address: 'nine-tie', amount: '9.00' }
];

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function rankedRows(rows){
    return [...rows].sort((a, b) => Number(b.amount) - Number(a.amount) || b.address_id - a.address_id)
        .map(({ address, amount }) => ({ address, amount }));
}

function tokenRow(){
    return {
        tick: 'NUM', supply: '100', max_supply: '100', max_mint: null,
        decimals: 2, lock_max_supply: 1, lock_mint: 1, description: '',
        owner: 'owner', action_index: 1, block_index: 2
    };
}

function makeDb(present, rows){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    db.resultCacheGeneration = async () => null;
    db.doQuery = sinon.stub().callsFake(async (config, sql) => {
        const query = flat(sql);
        if(query.includes('information_schema.COLUMNS'))
            return present ? [{ COLUMN_NAME: 'amount_num' }] : [];
        if(query.includes('SELECT id FROM index_tickers')) return [{ id: 7 }];
        if(query.includes('FROM tokens m')) return [tokenRow()];
        if(query.includes('count(*) as holder_count')){
            const total = rows.reduce((sum, row) => sum + Number(row.amount), 0);
            return [{ holder_count: rows.length, held_total: String(total) }];
        }
        if(query.includes('count(*) as total')) return [{ total: rows.length }];
        if(query.includes('FROM balances m')) return rankedRows(rows);
        throw new Error('Unexpected SQL: ' + query);
    });
    return db;
}

function holdersConfig(){
    return makeConfig({
        coin: 'BTC', type: 'api', data: {
            method: 'getHolders', search: 'NUM', type: 'token',
            sql: {
                order: 'DESC', limit: 100, apiOffset: 0,
                where: { data: 't3.tick=?', offset: '', offsetArgs: [] }
            }
        }
    });
}

function richListConfig(){
    return makeConfig({
        coin: 'BTC', type: 'api', data: {
            method: 'getRichList', search: 'NUM', type: 'token',
            sql: {
                order: 'DESC', limit: 100, apiOffset: 0,
                where: { data: '', offset: '', offsetArgs: [] }
            }
        }
    });
}

async function runHolders(present, rows = FIXTURE){
    const db = makeDb(present, rows);
    const result = await db.getHolders(holdersConfig());
    return { db, result, queries: db.doQuery.getCalls().map(call => flat(call.args[1])) };
}

async function runRichList(present, rows = FIXTURE){
    const db = makeDb(present, rows);
    const result = await db.getRichList(richListConfig());
    return { db, result, queries: db.doQuery.getCalls().map(call => flat(call.args[1])) };
}

function rankQuery(queries){
    return queries.find(query => query.includes('FROM balances m') && !query.includes('count('));
}

describe('balance amount_num compatibility reads', function () {
    it('returns identical holder rows and numeric tie order on both schema paths', async function () {
        const indexed = await runHolders(true);
        const legacy = await runHolders(false);
        const expected = ['ten', 'nine-tie', 'one', 'half', 'quarter'];
        expect(indexed.result).to.deep.equal(legacy.result);
        expect(indexed.result[0].map(row => row.address)).to.deep.equal(expected);
        expect(rankQuery(indexed.queries)).to.include('ORDER BY m.amount_num DESC, m.address_id DESC');
        expect(rankQuery(indexed.queries)).to.not.include('ABS(');
        expect(rankQuery(legacy.queries)).to.include(
            'ORDER BY ABS(CAST(m.amount AS DECIMAL(65,18))) DESC, m.address_id DESC');
    });

    it('returns identical rich list values and ranks on both schema paths', async function () {
        const indexed = await runRichList(true);
        const legacy = await runRichList(false);
        const indexedBalances = indexed.queries.filter(query => query.includes('FROM balances m'));
        const legacyBalances = legacy.queries.filter(query => query.includes('FROM balances m'));
        expect(indexed.result).to.deep.equal(legacy.result);
        expect(indexed.result[0].holders.map(row => row.address))
            .to.deep.equal(['ten', 'nine-tie', 'one', 'half', 'quarter']);
        expect(indexedBalances[0]).to.include('COALESCE(SUM(m.amount_num),0)');
        expect(indexedBalances[1]).to.include('ORDER BY m.amount_num DESC, m.address_id DESC');
        expect(legacyBalances[0]).to.include('COALESCE(SUM(CAST(m.amount AS DECIMAL(65,18))),0)');
        expect(legacyBalances[1]).to.include(
            'ORDER BY CAST(m.amount AS DECIMAL(65,18)) DESC, m.address_id DESC');
    });

    it('keeps statement counts constant for 5 and 50 holder fixtures', async function () {
        const fifty = Array.from({ length: 50 }, (unused, i) => ({
            address_id: i + 1, address: 'holder-' + i, amount: String(i + 1)
        }));
        for(const present of [true, false]){
            expect((await runHolders(present, FIXTURE)).db.doQuery.callCount)
                .to.equal((await runHolders(present, fifty)).db.doQuery.callCount).and.equal(4);
            expect((await runRichList(present, FIXTURE)).db.doQuery.callCount)
                .to.equal((await runRichList(present, fifty)).db.doQuery.callCount).and.equal(5);
        }
    });

    it('shares one cached column probe across both readers', async function () {
        for(const present of [true, false]){
            const db = makeDb(present, FIXTURE);
            await db.getHolders(holdersConfig());
            await db.getHolders(holdersConfig());
            await db.getRichList(richListConfig());
            const probes = db.doQuery.getCalls()
                .map(call => flat(call.args[1]))
                .filter(query => query.includes('information_schema.COLUMNS'));
            expect(probes).to.have.lengthOf(1);
        }
    });
});
