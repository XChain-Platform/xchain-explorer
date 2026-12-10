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
 * Unit tests for the standalone contract execution statistics reader.
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const { expect } = require('chai');
const { siblingCheckout, skipOrFail } = require('../../../../helpers/sibling_checkout.js');
const Database = require('../../../../../src/db/index.js');

let readiness = { ready: { execution: true }, counting: [] };
const readers = proxyquire('../../../../../src/db/readers/contracts/execution_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness },
});

function counterRows(total = 4){
    return [
        { scope: 'total', bucket: 'executions', value: String(total), last_index: '0' },
        { scope: 'total', bucket: 'exec_gas', value: '90071992547409931234', last_index: '0' },
        { scope: 'total', bucket: 'exec_callers', value: total === 4 ? '2' : '900', last_index: '0' },
        { scope: 'total', bucket: 'exec_constructor', value: '1', last_index: '0' },
        { scope: 'exec_status', bucket: 'valid', value: String(total - 3), last_index: '0' },
        { scope: 'exec_status', bucket: 'reverted', value: '1', last_index: '0' },
        { scope: 'exec_status', bucket: 'invalid: insufficient fee', value: '1', last_index: '0' },
        { scope: 'exec_status', bucket: 'mystery', value: '1', last_index: '0' },
    ];
}

function baseScenario(total = 4){
    return {
        tip: [{ block_index: 68139589, block_time: 1796520000, h24_block: 68139000, d30_block: 68000000 }],
        counters: counterRows(total),
        methods: [
            { bucket: 'poke', value: '6', last_index: '6519' },
            { bucket: 'enter', value: '6', last_index: '6470' },
            { bucket: 'constructor', value: '1', last_index: '6441' },
        ],
        recent: [{ h24: 0, d30: 6, newest_time: 1795641650 }],
        detail: [{ row_kind: 'largest', gas_used: '1000000', method: 'spin',
            contract_index: 6441, contract_name: 'QAEdge', action_index: 6443, newest_time: null }],
    };
}

function smallPlanScenario(){
    const scenario = baseScenario(4);
    scenario.counters = counterRows(4).filter(row => row.scope === 'total');
    scenario.counters.push(
        { scope: 'exec_status', bucket: 'valid', value: '3', last_index: '0' },
        { scope: 'exec_status', bucket: 'invalid: insufficient fee', value: '1', last_index: '0' });
    scenario.methods = [
        { bucket: 'poke', value: '2', last_index: '6519' },
        { bucket: 'enter', value: '1', last_index: '6470' },
    ];
    return scenario;
}

function largePlanScenario(){
    const scenario = baseScenario(5000);
    scenario.counters = counterRows(5000).filter(row => row.scope === 'total');
    scenario.counters.push(
        { scope: 'exec_status', bucket: 'valid', value: '4000', last_index: '0' },
        { scope: 'exec_status', bucket: 'reverted', value: '400', last_index: '0' },
        { scope: 'exec_status', bucket: 'invalid: large case', value: '300', last_index: '0' },
        { scope: 'exec_status', bucket: 'failed', value: '150', last_index: '0' },
        { scope: 'exec_status', bucket: 'out_of_resource', value: '100', last_index: '0' },
        { scope: 'exec_status', bucket: 'unknown', value: '50', last_index: '0' });
    scenario.methods = Array.from({ length: 300 }, (_, index) => ({
        bucket: 'method_' + index, value: String(300 - index), last_index: String(7000 - index),
    }));
    return scenario;
}

function resultFor(sql, args, scenario){
    if(/FROM blocks b\s+ORDER BY b\.block_index DESC/.test(sql)) return scenario.tip;
    if(/^SELECT scope, bucket, value, last_index FROM stats_counts/.test(sql)) return scenario.counters;
    if(/^SELECT bucket, value, last_index FROM stats_counts/.test(sql))
        return scenario.methods.slice(0, Number(args[args.length - 1]));
    if(/SELECT\s+SUM\(m\.block_index >= \?\)/.test(sql)) return scenario.recent;
    if(/'largest' AS row_kind/.test(sql)) return scenario.detail;
    throw new Error('Unexpected SQL: ' + sql);
}

function harness(scenario = baseScenario()){
    const calls = [];
    const db = {
        configInfo: { env: {} }, _reorgGen: {},
        async doQuery(config, sql, args = []){
            calls.push({ sql: sql.replace(/\s+/g, ' ').trim(), raw: sql, args });
            return resultFor(calls[calls.length - 1].sql, args, scenario);
        },
    };
    return { db, calls, config: { coin: 'TDOGE' } };
}

async function read(h){
    return (await readers.getExecutionStats.call(h.db, h.config))[0];
}

function expectBoundedExecutionReads(calls){
    for(const call of calls.filter(item => /contract_executions/.test(item.sql))){
        const recent = /m\.block_index >= \?/.test(call.sql);
        const walk = /ORDER BY m\.gas_used DESC, m\.action_index DESC LIMIT 1/.test(call.sql);
        expect(recent || walk, call.sql).to.equal(true);
    }
}

describe('contract execution statistics reader composition', () => {
    it('reaches Database.prototype', () => {
        expect(Database.prototype.getExecutionStats).to.be.a('function');
    });
});

describe('contract execution statistics reader statement plan', () => {
    beforeEach(() => { readiness = { ready: { execution: true }, counting: [] }; });

    it('keeps the same five bulk statements at small and large sizes', async () => {
        const small = harness(smallPlanScenario());
        const large = harness(largePlanScenario());
        const smallBody = await read(small);
        const largeBody = await read(large);
        expect(small.calls).to.have.length(5);
        expect(large.calls.map(call => call.sql)).to.deep.equal(small.calls.map(call => call.sql));
        expect(new Set(small.calls.map(call => call.sql)).size).to.equal(5);
        expect(smallBody.total).to.equal(4);
        expect(largeBody.total).to.equal(5000);
        expect(largeBody.callers).to.equal(900);
        expect(largeBody.by_status).to.deep.equal({
            valid: 4000, reverted: 400, invalid: 300,
            failed: 150, out_of_resource: 100, other: 50,
        });
        expect(Object.values(largeBody.by_status).reduce((sum, value) => sum + value, 0)).to.equal(5000);
        expect(smallBody.gas.total).to.equal('90071992547409931234');
        expectBoundedExecutionReads(small.calls);
        const bound = small.calls.flatMap(call => call.args).map(String);
        expect(bound).not.to.include.members(['valid', 'invalid: insufficient fee', 'poke', 'caller']);
    });

    it('serves the cache, invalidates on reorg, and shares a cold load', async () => {
        const cached = harness();
        await read(cached);
        await read(cached);
        expect(cached.calls).to.have.length(5);
        cached.db._reorgGen.TDOGE = 1;
        await read(cached);
        expect(cached.calls).to.have.length(10);
        const concurrent = harness();
        const [left, right] = await Promise.all([read(concurrent), read(concurrent)]);
        expect(left).to.deep.equal(right);
        expect(concurrent.calls).to.have.length(5);
    });

    it('answers an empty chain after the tip statement', async () => {
        const h = harness({ ...baseScenario(), tip: [] });
        const body = await read(h);
        expect(h.calls).to.have.length(1);
        expect(body).to.deep.equal({
            coin: 'TDOGE', tip: { block: 0, time: 0 }, total: 0,
            recent: { h24: 0, d30: 0, newest_time: null },
            by_status: { valid: 0, reverted: 0, invalid: 0, failed: 0, out_of_resource: 0, other: 0 },
            gas: { total: '0', largest: null }, callers: 0,
            constructor_calls: 0, methods: [], counting: [],
        });
    });
});

describe('contract execution statistics response folding', () => {
    beforeEach(() => { readiness = { ready: { execution: true }, counting: [] }; });

    it('folds statuses, constructors, recent calls, and the largest call', async () => {
        const body = await read(harness());
        expect(body.by_status).to.deep.equal({
            valid: 1, reverted: 1, invalid: 1, failed: 0, out_of_resource: 0, other: 1,
        });
        expect(Object.values(body.by_status).reduce((a, b) => a + b, 0)).to.equal(body.total);
        expect(body.constructor_calls).to.equal(1);
        expect(body.methods.map(row => row.method)).to.deep.equal(['poke', 'enter']);
        expect(body.recent).to.deep.equal({ h24: 0, d30: 6, newest_time: 1795641650 });
        expect(body.gas.largest).to.include({ gas_used: '1000000', method: 'spin', action_index: 6443 });
    });

    it('uses a Map for user method names, reorders ties, and caps at twenty', async () => {
        const scenario = baseScenario(30);
        scenario.methods = [
            { bucket: 'constructor', value: '99', last_index: '999' },
            { bucket: 'toString', value: '5', last_index: '20' },
            { bucket: '__proto__', value: '3', last_index: '12' },
            ...Array.from({ length: 18 }, (_, i) => ({ bucket: 'm' + i, value: '1', last_index: String(17 - i) })),
        ];
        const body = await read(harness(scenario));
        expect(body.methods).to.have.length(20);
        expect(body.methods[0]).to.deep.equal({ method: 'toString', count: 5, last_index: 20 });
        expect(body.methods[1]).to.deep.equal({ method: '__proto__', count: 3, last_index: 12 });
        expect(body.methods.map(row => row.method)).to.deep.equal([
            'toString', '__proto__', ...Array.from({ length: 18 }, (_, i) => 'm' + i),
        ]);
        expect(body.methods.some(row => row.method === 'constructor')).to.equal(false);
    });

    it('looks up the newest call only when the thirty-day window is empty', async () => {
        const scenario = baseScenario();
        scenario.recent = [{ h24: null, d30: 0, newest_time: null }];
        scenario.detail.push({ row_kind: 'newest', newest_time: 1700000000 });
        const h = harness(scenario);
        const body = await read(h);
        expect(body.recent).to.deep.equal({ h24: 0, d30: 0, newest_time: 1700000000 });
        expect(h.calls[4].sql).to.include('UNION ALL');
        expect(h.calls[4].sql).to.include('ORDER BY m.action_index DESC LIMIT 1');
    });

    it('nulls only counter-backed sections while execution counters build', async () => {
        readiness = { ready: { execution: false }, counting: ['execution'] };
        const h = harness();
        const body = await read(h);
        expect(h.calls).to.have.length(3);
        expect(h.calls.some(call => /stats_counts/.test(call.sql))).to.equal(false);
        expect(body).to.include({ total: null, by_status: null, callers: null, constructor_calls: null, methods: null });
        expect(body.gas.total).to.equal(null);
        expect(body.gas.largest.gas_used).to.equal('1000000');
        expect(body.counting).to.deep.equal(['execution']);
    });
});

const SQL_DIR = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'xchain-indexer', 'src', 'sql');
const TABLES = ['blocks', 'contract_executions', 'index_statuses', 'contracts', 'stats_counts'];

function columnsFor(table){
    const ddl = fs.readFileSync(path.join(SQL_DIR, table + '.sql'), 'utf8');
    const body = ddl.match(new RegExp('CREATE TABLE ' + table + ' \\(([\\s\\S]*?)\\)\\s*(?:ENGINE[^;]*)?;'));
    return new Set(body[1].split('\n').map(line => line.trim()).filter(line => /^[a-z_]+\s/.test(line))
        .map(line => line.split(/\s+/)[0]));
}

function sqlAliases(sql){
    const aliases = {};
    const expression = /(?:FROM|JOIN)\s+(blocks|contract_executions|index_statuses|contracts|stats_counts)\s+([a-z][a-z0-9]*)/gi;
    for(const match of sql.matchAll(expression)) aliases[match[2]] = match[1];
    return aliases;
}

describe('contract execution statistics SQL against sibling DDL', () => {
    it('names only real columns on every aliased base table', async function(){
        const verdict = siblingCheckout(__dirname, path.join(SQL_DIR, 'blocks.sql'));
        if(!verdict.usable) return skipOrFail(this, verdict, 'the execution statistics DDL guard');
        const columns = Object.fromEntries(TABLES.map(table => [table, columnsFor(table)]));
        const h = harness();
        await read(h);
        for(const call of h.calls){
            const aliases = sqlAliases(call.raw);
            for(const match of call.raw.matchAll(/\b([a-z][a-z0-9]*)\.([a-z_]+)\b/gi)){
                if(!aliases[match[1]]) continue;
                expect(columns[aliases[match[1]]].has(match[2]), match[0] + ' in ' + call.sql).to.equal(true);
            }
        }
    });
});
