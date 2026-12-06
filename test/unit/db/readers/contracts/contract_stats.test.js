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
const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { activationTime } = require('../../../../../src/contract/owner_withdraw.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { siblingCheckout, skipOrFail } = require('../../../../helpers/sibling_checkout.js');
const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});
let readiness = { ready: { contract: true, execution: true }, counting: [] };
const statsMethods = proxyquire('../../../../../src/db/readers/contracts/contract_stats.js', {
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});
const ACTIVATION = activationTime('testnet');
function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}
function normalized(sql){
    return flat(sql).replace(/IN \((?:\?,?)+\)/g, 'IN (?)');
}
function config(){
    return makeConfig({ coin: 'TDOGE', type: 'api', data: { method: 'getContractStats', search: null } });
}
function contractRow(board, id, extras = {}){
    return {
        board, action_index: id, code_hash: 'hash-' + id, cooldown_blocks: null,
        meta_name: 'Contract ' + id, meta_version: '1.0.0', source: 'source-' + id,
        block_index: 68000000 + id, timestamp: 1763000000 + id, status: 'valid', ...extras
    };
}
function counterRows(size){
    const statuses = size === 'large'
        ? [['valid', 40], ['invalid-a', 8], ['invalid-b', 7], ['unknown', 5]]
        : [['valid', 2], ['invalid: insufficient fee (native coin output required)', 1]];
    const rows = statuses.map(([bucket, value]) => ({ scope: 'contract_status', bucket, value, last_index: 0 }));
    return rows.concat([
        { scope: 'total', bucket: 'contracts', value: size === 'large' ? 60 : 3, last_index: 0 },
        { scope: 'total', bucket: 'contracts_valid', value: size === 'large' ? 40 : 2, last_index: 0 },
        { scope: 'total', bucket: 'contract_deployers', value: size === 'large' ? 3 : 2, last_index: 0 },
        { scope: 'total', bucket: 'contract_code_hashes', value: size === 'large' ? 13 : 2, last_index: 0 },
        { scope: 'total', bucket: 'contract_stakes', value: 4, last_index: 0 },
        { scope: 'contract_feature', bucket: 'cooldown', value: 7, last_index: 0 },
        { scope: 'contract_feature', bucket: 'owner_withdraw_optin', value: 1, last_index: 0 },
        { scope: 'contract_nooptin_time', bucket: String(ACTIVATION - 1).padStart(12, '0'), value: 1, last_index: 0 }
    ]);
}
function topRows(size){
    const templateCount = size === 'large' ? 6 : 1;
    const usedCount = size === 'large' ? 40 : 2;
    const templates = Array.from({ length: templateCount }, (unused, index) => ({
        board: 'contract_code', bucket: index === 0
            ? '54a066a1000000000000000000000000000000000000000000000000006d597a' : 'hash-' + index,
        value: String(4 - Math.min(index, 2) + (size === 'large' ? 5 : 0)),
        last_index: String(size === 'large' ? 5000 + index : 6441)
    }));
    const used = Array.from({ length: usedCount }, (unused, index) => ({
        board: 'exec_contract_calls', bucket: String(index ? 6000 + index : 5462),
        value: String(index ? Math.max(1, 8 - index) : 9), last_index: String(9001 + index)
    }));
    return templates.concat(used);
}
function selectedTopRows(size, board, limit){
    return topRows(size).filter(row => row.board === board)
        .sort((a, b) => Number(b.value) - Number(a.value) || Number(b.last_index) - Number(a.last_index))
        .slice(0, limit);
}
function detailRows(size){
    const count = size === 'large' ? 5 : 2;
    const rows = [];
    for(let index = 0; index < count; index++){
        const id = String(index ? 6000 + index : 5462);
        rows.push({ scope: 'exec_contract_callers', bucket: id, value: index + 1, last_index: 0 });
        rows.push({ scope: 'exec_contract_last', bucket: id, value: 9001 + index, last_index: 0 });
    }
    return rows;
}
function sourceRows(size){
    const newestCount = size === 'large' ? 8 : 1;
    const newest = Array.from({ length: newestCount }, (unused, index) => contractRow('newest', 6441 + index, {
        meta_name: index ? 'Newest ' + index : 'QAEdge', block_index: 68077502 + index,
        timestamp: 1763431200 + index
    }));
    const selected = selectedTopRows(size, 'contract_code', 10)
        .concat(selectedTopRows(size, 'exec_contract_calls', 5));
    const ids = selected.map(row => row.board === 'contract_code' ? Number(row.last_index) : Number(row.bucket));
    const contracts = Array.from(new Set(ids), id => contractRow('ids', id, {
        meta_name: id === (size === 'large' ? 5000 : 6441)
            ? null : (id === 5462 ? 'Race Night MVP' : 'Contract ' + id),
        cooldown_blocks: id === (size === 'large' ? 5000 : 6441) ? 6 : null
    }));
    const last = Array.from({ length: size === 'large' ? 5 : 2 }, (unused, index) => ({
        ...contractRow('last', 9001 + index), block_index: 68000330 + index, timestamp: 1760493600 + index
    }));
    return newest.concat(contracts, last);
}

function windowRows(size){
    const deploys = size === 'large' ? 60 : 1;
    const calls = size === 'large' ? 25 : 1;
    const rows = Array.from({ length: deploys }, (unused, index) => ({
        board: 'deploy', item: 7000 + index, timestamp: 1763431200 + index, n: 1, name: null
    }));
    for(let index = 0; index < calls; index++) rows.push({
        board: 'call', item: index ? 7000 + index : 6441, timestamp: null,
        n: index ? 1 : 6, name: index ? 'Recent ' + index : 'QAEdge'
    });
    return rows;
}

function fixture(size = 'small'){
    const edgeCount = size === 'large' ? 12 : 1;
    return {
        counters: counterRows(size), top: topRows(size), details: detailRows(size),
        source: sourceRows(size), window: windowRows(size),
        edge: Array.from({ length: edgeCount }, (unused, index) => ({
            action_index: 8000 + index, meta_json: '{}', block_index: 68090000 + index,
            timestamp: ACTIVATION + 10 + index
        }))
    };
}

function responseFor(data, options, sql, args){
    if(sql.includes('FROM blocks t')) return options.empty ? [] : [{
        block_index: 68100000n, block_time: 1764900000n, window_from: 68000000n
    }];
    if(sql.includes('AS board, x.bucket')){
        const boards = args.filter(value => value === 'contract_code' || value === 'exec_contract_calls');
        const uniqueBoards = boards.filter((board, index) => boards.indexOf(board) === index);
        return uniqueBoards.flatMap(board => {
            if(options.empty || (options.noCalls && board === 'exec_contract_calls')) return [];
            const limit = board === 'contract_code' ? 10 : 5;
            return data.top.filter(row => row.board === board)
                .sort((a, b) => Number(b.value) - Number(a.value) ||
                    Number(b.last_index) - Number(a.last_index))
                .slice(0, limit).map(({ bucket, value, last_index }) => ({
                    board, bucket, value, last_index
                }));
        });
    }
    if(sql.includes('FROM stats_counts WHERE scope IN')) return options.empty ? [] : data.counters;
    if(sql.includes('FROM stats_counts WHERE (scope=')) return options.empty ? [] : data.details;
    if(sql.includes("SELECT 'newest' AS board")) return options.empty ? [] : data.source;
    if(sql.includes("SELECT 'deploy' AS board")) return options.empty || options.noWindow ? [] : data.window;
    if(sql.includes('SELECT m.action_index, m.meta_json')) return options.empty ? [] : data.edge;
    throw new Error('unexpected statement: ' + sql + ' args=' + JSON.stringify(args || []));
}

function makeDb(data = fixture(), options = {}){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getContractStats', Object.getOwnPropertyDescriptor(statsMethods, 'getContractStats'));
    db._reorgGen = { TDOGE: 0 };
    db.decoderDb = { TDOGE: 'decoder_test' };
    db.doQuery = sinon.stub().callsFake(async (cfg, query, args) => responseFor(data, options, flat(query), args));
    db.doDecoderQuery = sinon.stub().callsFake(async (cfg, query, args) =>
        args.filter((unused, index) => index % 3 === 0).flatMap(block => [{
            requested_block_index: block, block_index: block, block_time: ACTIVATION + 10
        }, {
            requested_block_index: block, block_index: block - 1, block_time: ACTIVATION - 1
        }]));
    return db;
}

function calls(db){
    return db.doQuery.getCalls().map(call => ({
        text: flat(call.args[1]), normalized: normalized(call.args[1]), args: call.args[2] || []
    }));
}

function expectTopStatement(call){
    expect(call.text).to.equal(
        '(SELECT ? AS board, x.bucket, x.value, x.last_index FROM ' +
        '(SELECT bucket, value, last_index FROM stats_counts WHERE scope=? AND value >= ? ' +
        'ORDER BY value DESC, last_index DESC LIMIT ?) x) UNION ALL ' +
        '(SELECT ? AS board, x.bucket, x.value, x.last_index FROM ' +
        '(SELECT bucket, value, last_index FROM stats_counts WHERE scope=? ' +
        'ORDER BY value DESC, last_index DESC LIMIT ?) x)');
    expect(call.args).to.deep.equal([
        'contract_code', 'contract_code', '2', 10,
        'exec_contract_calls', 'exec_contract_calls', 5
    ]);
}

function expectSevenStatementPlan(db){
    const captured = calls(db);
    expect(captured).to.have.length(7);
    expect(new Set(captured.map(call => call.text)).size).to.equal(7);
    expect(captured[0].text).to.include('FROM blocks t');
    expect(captured[1].args).to.include('contract_status');
    expectTopStatement(captured[2]);
    expect(captured[3].args).to.include('exec_contract_callers');
    expect(captured[4].text).to.include("'newest' AS board");
    expect(captured[5].text).to.include("'deploy' AS board");
    expect(captured[6].text).to.include('m.meta_json');
    expect(captured.some(call => /contract_index\s*=\s*\?/.test(call.text))).to.equal(false);
    expect(db.doDecoderQuery.callCount).to.be.at.most(1);
}

describe('getContractStats statement plan and cache', function(){
    beforeEach(function(){ readiness = { ready: { contract: true, execution: true }, counting: [] }; });

    for(const size of ['small', 'large']){
        it('uses the fixed bulk statement plan for a ' + size + ' cold load', async function(){
            const data = fixture(size);
            const db = makeDb(data);
            const [body] = await db.getContractStats(config());
            expectSevenStatementPlan(db);
            expect(body.newest).to.have.length(size === 'large' ? 5 : 1);
            expect(body.most_used).to.have.length(size === 'large' ? 5 : 2);
            expect(body.templates).to.have.length(size === 'large' ? 6 : 1);
            expect(body.recent_calls.contracts).to.equal(size === 'large' ? 25 : 1);
            expect(body.contracts_total).to.equal(size === 'large' ? 60 : 3);
            expect(body.features.owner_withdraw).to.equal(size === 'large' ? 14 : 3);
            expect(data.top.filter(row => row.board === 'exec_contract_calls')).to.have.length(
                size === 'large' ? 40 : 2);
            expect(data.edge).to.have.length(size === 'large' ? 12 : 1);
            if(size === 'small'){
                const ids = new Set(data.source.filter(row => row.board !== 'last')
                    .map(row => Number(row.action_index)));
                expect(ids).to.have.length(3);
            }
            expect(body.counting).to.deep.equal([]);
        });
    }

    it('keeps statement order and normalized text independent of data size', async function(){
        const small = makeDb(fixture('small'));
        const large = makeDb(fixture('large'));
        await small.getContractStats(config());
        await large.getContractStats(config());
        expect(calls(small).map(call => call.normalized)).to.deep.equal(
            calls(large).map(call => call.normalized));
    });

    it('uses cache, reorg invalidation and one concurrent cold load', async function(){
        const db = makeDb();
        await Promise.all([db.getContractStats(config()), db.getContractStats(config())]);
        expect(db.doQuery.callCount).to.equal(7);
        await db.getContractStats(config());
        expect(db.doQuery.callCount).to.equal(7);
        db._reorgGen.TDOGE++;
        await db.getContractStats(config());
        expect(db.doQuery.callCount).to.equal(14);
    });

    it('skips the execution detail statement when no contract was called', async function(){
        const db = makeDb(fixture(), { noCalls: true });
        const [body] = await db.getContractStats(config());
        expect(db.doQuery.callCount).to.equal(6);
        expect(body.most_used).to.deep.equal([]);
        expect(calls(db).some(call => call.text.includes('exec_contract_callers'))).to.equal(false);
    });
});

describe('getContractStats response semantics', function(){
    beforeEach(function(){ readiness = { ready: { contract: true, execution: true }, counting: [] }; });

    it('returns the ordered contract statistics shape with Number values', async function(){
        const [body] = await makeDb().getContractStats(config());
        expect(body).to.deep.equal({
            coin: 'TDOGE', tip: { block: 68100000, time: 1764900000 },
            window: { days: 30, from_time: 1762308000, to_time: 1764900000 },
            contracts_total: 3, valid_total: 2,
            by_status: [{ status: 'valid', count: 2 },
                { status: 'invalid: insufficient fee (native coin output required)', count: 1 }],
            deployers: 2, code_hashes: 2, deploys: { d7: 0, d30: 1, newest_time: 1763431200 },
            features: { cooldown: 7, owner_withdraw: 3, stake_rows: 4 },
            newest: [{ rank: 1, contract_index: 6441, name: 'QAEdge', version: '1.0.0',
                source: 'source-6441', block_index: 68077502, block_time: 1763431200, status: 'valid' }],
            most_used: [{ rank: 1, contract_index: 5462, name: 'Race Night MVP', calls: 9,
                callers: 1, last_block: 68000330, last_time: 1760493600 },
                { rank: 2, contract_index: 6001, name: 'Contract 6001', calls: 7,
                    callers: 2, last_block: 68000331, last_time: 1760493601 }],
            recent_calls: { calls: 6, contracts: 1,
                top: { contract_index: 6441, name: 'QAEdge', calls: 6 } },
            templates: [{ rank: 1,
                code_hash: '54a066a1000000000000000000000000000000000000000000000000006d597a',
                name: null, deploys: 4, cooldown_blocks: 6 }], counting: []
        });
    });

    it('answers an empty chain with zeros while preserving the schema canary', async function(){
        const db = makeDb(fixture(), { empty: true, noCalls: true });
        const [body] = await db.getContractStats(config());
        expect(db.doQuery.callCount).to.equal(6);
        expect(calls(db).find(call => call.text.includes("'deploy' AS board")).args).to.deep.equal([0, 0]);
        expect(body).to.deep.equal({
            coin: 'TDOGE', tip: { block: 0, time: 0 }, window: { days: 30, from_time: 0, to_time: 0 },
            contracts_total: 0, valid_total: 0, by_status: [], deployers: 0, code_hashes: 0,
            deploys: { d7: 0, d30: 0, newest_time: null },
            features: { cooldown: 0, owner_withdraw: 0, stake_rows: 0 }, newest: [], most_used: [],
            recent_calls: { calls: 0, contracts: 0, top: null }, templates: [], counting: []
        });
    });

    it('keeps the unbounded newest deployment time outside the 30-day window', async function(){
        const data = fixture();
        const newest = data.source.find(row => row.board === 'newest');
        newest.timestamp = 1762307999;
        const [body] = await makeDb(data, { noWindow: true }).getContractStats(config());
        expect(body.deploys).to.deep.equal({ d7: 0, d30: 0, newest_time: 1762307999 });
    });
});

describe('getContractStats ranking and readiness semantics', function(){
    beforeEach(function(){ readiness = { ready: { contract: true, execution: true }, counting: [] }; });

    it('orders unknown status, caps boards, applies ties and preserves missing names', async function(){
        const data = fixture('large');
        data.counters.push({ scope: 'contract_status', bucket: '', value: 9, last_index: 0 });
        data.top.push({ board: 'exec_contract_calls', bucket: '9999', value: '9', last_index: '9999' });
        data.source = data.source.filter(row => Number(row.action_index) !== 9999);
        const [body] = await makeDb(data).getContractStats(config());
        expect(body.by_status[0]).to.deep.equal({ status: 'valid', count: 40 });
        expect(body.by_status.find(row => row.status === 'unknown').count).to.equal(9);
        expect(body.newest).to.have.length(5);
        expect(body.templates).to.have.length(6);
        expect(body.most_used).to.have.length(5);
        expect(body.most_used[0].contract_index).to.equal(9999);
        expect(body.most_used.find(row => row.contract_index === 9999).name).to.equal(null);
    });

    it('nulls unavailable families and runs no counter-family statements', async function(){
        readiness = { ready: { contract: false, execution: false }, counting: ['execution', 'contract'] };
        const db = makeDb();
        const [body] = await db.getContractStats(config());
        for(const key of ['contracts_total', 'valid_total', 'by_status', 'deployers',
            'code_hashes', 'features', 'templates', 'most_used']) expect(body[key]).to.equal(null);
        expect(body.counting).to.deep.equal(['contract', 'execution']);
        expect(calls(db).some(call => call.text.includes('stats_counts'))).to.equal(false);
        expect(calls(db).some(call => call.text.includes('m.meta_json'))).to.equal(false);
    });

    it('bounds source reads and excludes constructor rows from the window', async function(){
        const db = makeDb(fixture('large'));
        await db.getContractStats(config());
        const captured = calls(db);
        const window = captured.find(call => call.text.includes("'deploy' AS board"));
        expect(window.text).to.include('e.contract_index <> e.action_index');
        expect(window.args).to.deep.equal([68000000, 68000000]);
        for(const call of captured){
            if(call.text.includes('FROM contracts m'))
                expect(call.text).to.match(/m\.action_index IN|ORDER BY m\.action_index DESC LIMIT 5|m\.block_index [<>]/);
            if(call.text.includes('FROM contract_executions e'))
                expect(call.text).to.include('WHERE e.block_index >= ?');
        }
    });
});

describe('getContractStats SQL against indexer DDL', function(){
    const ddlDir = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'xchain-indexer', 'src', 'sql');
    const tables = ['contracts', 'actions', 'transactions', 'blocks', 'index_addresses',
        'index_statuses', 'contract_executions', 'contract_stakes', 'stats_counts'];
    let columns;

    before(function(){
        for(const table of tables){
            const verdict = siblingCheckout(__dirname, path.join(ddlDir, table + '.sql'));
            if(!verdict.usable) return skipOrFail(this, verdict, 'the contract-stats SQL schema guard');
        }
        columns = {};
        for(const table of tables){
            const ddl = fs.readFileSync(path.join(ddlDir, table + '.sql'), 'utf8');
            const match = ddl.match(new RegExp('CREATE TABLE ' + table + ' \\(([\\s\\S]*?)\\)\\s*(?:ENGINE|;)'));
            expect(match, table + ' CREATE TABLE').to.not.equal(null);
            columns[table] = new Set(match[1].split('\n').map(line => line.trim())
                .filter(line => /^[a-z_]+\s/i.test(line)).map(line => line.split(/\s+/)[0]));
        }
    });

    it('names only columns present on every aliased real table', async function(){
        const db = makeDb(fixture('large'));
        await db.getContractStats(config());
        for(const call of calls(db)){
            const aliases = {};
            for(const match of call.text.matchAll(/(?:FROM|JOIN)\s+(\w+)\s+(\w+)/g))
                aliases[match[2]] = match[1];
            for(const match of call.text.matchAll(/\b(\w+)\.(\w+)\b/g)){
                if(match[1] === 'x') continue;
                const table = aliases[match[1]];
                if(!table) continue;
                expect(columns[table], table).to.be.instanceOf(Set);
                expect(columns[table].has(match[2]), table + '.' + match[2]).to.equal(true);
            }
        }
    });
});
