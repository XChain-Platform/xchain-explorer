// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { expect } = require('chai');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { openDispenserChain } = require('../../../../helpers/dispenser_chain_sqlite.js');
const { runListQuery } = require('../../../../../src/db/query_sql/data_rows.js');
const { laneStatement, TWO_PARTY_DENSE_SQL, DEFAULT_DENSE_ROWS } = require('../../../../../src/db/query_sql/where_source_lanes.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

let chain, db, statements;

function setup(){
    chain = openDispenserChain();
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
    statements = [];
    db.resultCacheGeneration = async () => null;
    db.doQuery = async (config, sql, args) => {
        statements.push({ sql, args });
        return chain.query(sql, args);
    };
}

function config(search = 'pay', open = '1', transport = 'api'){
    return makeConfig({ type: transport, data: { method: 'getDispensers', type: 'address', search, query: { open } } });
}

function density(dense){
    const query = db.doQuery;
    db.doQuery = async (cfg, sql, args) => sql === TWO_PARTY_DENSE_SQL.getDispensers
        ? [{ total: dense ? DEFAULT_DENSE_ROWS : 0 }] : query(cfg, sql, args);
}

async function listed(cfg){
    const [query, args, count, page] = await db.getQuery(cfg);
    return runListQuery(db, cfg, query, args, count, page);
}

function seed(){
    chain.token('GOODS');
    const source = chain.dispenser({ source: 'pay', pay: 'elsewhere' });
    const fallback = chain.dispenser({ source: 'pay', pay: 'elsewhere' });
    chain.run('UPDATE actions SET source_id=NULL WHERE action_index=?', fallback);
    const both = chain.dispenser({ source: 'pay' });
    const cancelling = chain.dispenser();
    chain.lifecycle(cancelling, 'cancelling');
    const closed = chain.dispenser();
    chain.lifecycle(closed, 'cancelled');
    const missing = chain.dispenser();
    chain.run('DELETE FROM dispenser_statuses WHERE dispenser_action_index=?', missing);
    const foreign = chain.dispenser({ source: 'stranger', pay: 'elsewhere' });
    return { open: [cancelling, both, fallback, source], mine: [source, fallback, both, cancelling, closed, missing], foreign };
}

describe('open dispenser address guard', function(){
    beforeEach(setup);
    afterEach(() => chain.sqlite.close());

    for(const dense of [false, true]){
        for(const transport of ['api', 'explorer']){
            it(`guards rows and totals without changing binds for ${dense ? 'dense' : 'sparse'} ${transport} requests`, async () => {
                seed();
                density(dense);
                await listed(config('pay', '1', transport));
                const ran = statements.filter(({ sql }) => sql.includes('FROM dispenser_statuses po'));
                expect(ran).to.have.length(2);
                for(const { sql, args } of ran){
                    const guard = sql.match(/CASE WHEN (.*?) THEN \(\s*SELECT ps.status FROM dispenser_statuses po/);
                    expect(guard, sql).to.not.equal(null);
                    expect(guard[1]).to.include(`a1.source_id=${chain.address('pay')}`);
                    expect(guard[1]).to.include(`t1.source_id=${chain.address('pay')}`);
                    expect(guard[1]).to.include(`m.get_address_id=${chain.address('pay')}`);
                    expect(sql).to.include("END IN ('open','cancelling')");
                    expect((sql.match(/\?/g) || []).length).to.equal(args.length);
                }
            });
        }

        it(`keeps the same ordered rows and total in the ${dense ? 'dense' : 'sparse'} lane`, async () => {
            const expected = seed();
            density(dense);
            for(const address of ['pay', 'owner', 'stranger', 'unknown']){
                const guarded = await listed(config(address));
                const original = db.doQuery;
                db.doQuery = (cfg, sql, args) => original(cfg,
                    sql.replace(/CASE WHEN .*? THEN (\(\s*SELECT ps.status FROM dispenser_statuses po[\s\S]*?LIMIT 1\s*\)) END IN /, '$1 IN '), args);
                let baseline;
                try { baseline = await listed(config(address)); }
                finally { db.doQuery = original; }
                expect(guarded, address).to.deep.equal(baseline);
                if(address === 'pay'){
                    expect(guarded[0].map((row) => Number(row.action_index))).to.deep.equal(expected.open);
                    expect(guarded[1]).to.equal(expected.open.length);
                }
                if(address === 'unknown') expect(guarded).to.deep.equal([[], 0]);
            }
        });
    }
});

describe('open dispenser address guard', function(){
    beforeEach(setup);
    afterEach(() => chain.sqlite.close());

    it('does not read a foreign dispenser status even when the guard is evaluated for every row', async () => {
        const expected = seed();
        density(true);
        await listed(config());
        const statement = statements.find(({ sql }) => sql.includes('CASE WHEN'));
        expect(statement).to.not.equal(undefined);
        const sql = statement.sql;
        const guard = sql.match(/ AND (CASE WHEN[\s\S]*? END IN \('open','cancelling'\))/);
        expect(guard).to.not.equal(null);
        const reads = [];
        chain.sqlite.function('read_status', (index, status) => { reads.push(Number(index)); return status; });
        const expression = guard[1].replace('SELECT ps.status', 'SELECT read_status(m.action_index, ps.status)');
        const rows = chain.query(`SELECT m.action_index, ${expression} AS keeps FROM dispensers m
            INNER JOIN actions a1 ON (a1.action_index=m.action_index)
            LEFT JOIN transactions t1 ON (t1.tx_index=a1.tx_index)`, []);
        expect(reads).to.not.include(expected.foreign);
        expect([...new Set(reads)]).to.have.members(expected.mine.slice(0, -1));
        expect(rows.filter((row) => row.keeps).map((row) => Number(row.action_index)))
            .to.have.members(expected.open);
    });

    it('guards an unknown address with NULL and keeps closed and unfiltered requests unchanged', async () => {
        seed();
        await listed(config('unknown'));
        const filtered = statements.filter(({ sql }) => sql.includes('FROM dispenser_statuses po'));
        expect(filtered).to.have.length(2);
        for(const { sql } of filtered) expect(sql).to.include('CASE WHEN (a1.source_id=NULL');
        for(const open of ['0', null]){
            statements.length = 0;
            const all = await listed(config('pay', open));
            expect(all[1]).to.equal(6);
            expect(statements.some(({ sql }) => sql.includes('CASE WHEN'))).to.equal(false);
        }
    });

    it('leaves unresolved statements unchanged instead of inlining an untrusted id', async () => {
        const cfg = config();
        const [sql] = await db.getQuery(cfg);
        for(const id of [undefined, '1 OR 1=1', NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]){
            cfg.data.sql.where.dataArgs = [id];
            expect(laneStatement(cfg, sql)).to.equal(sql);
        }
    });
});
