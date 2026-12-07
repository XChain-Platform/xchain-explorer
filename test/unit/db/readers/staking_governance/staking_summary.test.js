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
 * XChain Explorer - staking summary reader statement plan
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

let readiness = { ready: { staking: true }, counting: [] };
const summaryMethods = proxyquire(
    '../../../../../src/db/readers/staking_governance/staking_summary.js', {
        '../../stats_read_model.js': { statsReadiness: async () => readiness }
    });

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}
function config(){
    return makeConfig({ coin: 'TBTC', type: 'api', data: { method: 'getStakingSummary' } });
}

const CAPABILITIES = ['full_node', 'attestation', 'oracle_publish', 'cross_chain', 'price'];
function pubkey(id){
    return 'signing-key-' + id;
}
function capabilityRows(keys = 9, names = CAPABILITIES){
    const rows = [];
    for(let id = 1; id <= keys; id += 1)
        for(const capability of names) rows.push({
            signing_pubkey: id % 2 ? pubkey(id).toUpperCase() : pubkey(id),
            capability,
            qualified: id <= 6 ? 1 : 0,
            self_test_ok: id <= 6 ? 1 : 0,
            enabled: 1
        });
    return rows;
}
function registryRows(keys = 9){
    return Array.from({ length: keys }, (_, index) => {
        const id = index + 1;
        const status = id <= 2 ? 'active' : (id === 3 ? 'peered' : 'unregistered');
        return { signing_pubkey: pubkey(id), addr: null, chains: null, status };
    });
}
function registryMap(){
    return Object.fromEntries(registryRows().map(row => [row.signing_pubkey, {
        addr: row.addr, chains: row.chains, status: row.status
    }]));
}
function stakeKeyRows(signingKeys){
    const valid = signingKeys === 3 ? [11, 2, 5] : [5, 6, 2, 5];
    const active = signingKeys === 3 ? [10, 0, 2] : [5, 5, 0, 2];
    const rows = [];
    valid.slice(0, signingKeys).forEach((value, index) =>
        rows.push(['stake_key_valid', String(index + 1), String(value)]));
    active.slice(0, signingKeys).forEach((value, index) => {
        if(value) rows.push(['stake_key_active', String(index + 1), String(value)]);
    });
    return rows;
}
function counterRows(signingKeys = 9, withAttest = true, unstakeStates = 1){
    const rows = [
        ['stake_rows', 'all', '19'], ['stake_rows', 'active', '12'],
        ['stake_rows', 'pending', '0'], ['stake_rows', 'deactivated', '6'],
        ['stake_amount', 'active', '250110'], ['stake_amount', 'pending', '0'],
        ['stake_amount', 'deactivated', '150000'], ['stake_status', 'valid', '18'],
        ['stake_status', 'invalid: insufficient funds (STAKE)', '1'],
        ['stake_version', '1', '13'], ['stake_version', '2', '5'],
        ['total', 'stake_signing_keys', String(signingKeys)],
        ['total', 'stake_active_signing_keys', '7'], ['total', 'stakers', '13'],
        ['unstake_rows', 'completed', '6'],
        ['unstake_rows', 'invalid: insufficient funds (UNSTAKE)', '1'],
        ['unstake_amount', 'completed', '150000'],
        ['unstake_amount', 'invalid: insufficient funds (UNSTAKE)', '1000'],
        ['stake_month', '2026-08', '6'], ['stake_month', '2026-09', '12'],
        ['stake_month', '2026-10', '1'], ['unstake_month', '2026-08', '1'],
        ['unstake_month', '2026-09', '5'], ['unstake_month', '2026-10', '1']
    ];
    for(let index = 1; index < unstakeStates; index++)
        rows.push(['unstake_rows', 'unused-' + index, '0']);
    rows.push(...stakeKeyRows(signingKeys));
    if(withAttest) rows.push(
        ['total', 'attest_validators', '9'], ['attest', 'fulfilled', '101'],
        ['attest', 'missed', '4'], ['attest', 'slashed', '1']);
    return rows.map(row => ({ scope: row[0], bucket: row[1], value: row[2], last_index: '165028' }));
}
function makeDb(options = {}){
    const configInfo = createConfigInfoStub();
    const capabilities = Object.hasOwn(options, 'capabilities')
        ? options.capabilities : capabilityRows();
    const validators = options.registryRows || registryRows();
    const hubOperational = options.hubOperational === false ? null : {
        enabled: () => true,
        getValidatorCapabilities: sinon.stub().resolves(capabilities),
        getFederationValidators: sinon.stub().resolves(validators)
    };
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational });
    if(options.coLocated !== false)
        db.checkpointDb = { TBTC: { name: 'XChain_Hub', chain: 'BTC', network: 'testnet' } };
    Object.defineProperty(db, 'getStakingSummary',
        Object.getOwnPropertyDescriptor(summaryMethods, 'getStakingSummary'));
    const counters = options.counters || counterRows(
        options.signingKeys || 9, options.withAttest !== false, options.unstakeStates || 1);
    db.doQuery = sinon.stub().callsFake(async (cfg, query, args) => {
        const sql = flat(query);
        if(sql.includes('b.block_index AS tip'))
            return [{ tip: '165028', tip_time: '1796428800' }];
        if(sql.startsWith('SELECT scope, bucket, value')) return counters;
        if(sql.includes("'min' AS edge")) return Object.hasOwn(options, 'quality')
            ? options.quality : (options.withAttest === false ? [] : [
                { edge: 'min', bucket: '0.81234', value: '3' },
                { edge: 'max', bucket: '0.99876', value: '1' }
            ]);
        if(sql.includes('newest_stake_block')) return [options.seeks || {
            newest_stake_block: '164990', newest_stake_time: '1796400000',
            newest_join_block: '164900', newest_join_time: '1796300000',
            latest_deactivation_block: '164500',
            last_attestation_block: options.withAttest === false ? null : '165020',
            next_release_block: null, latest_release_block: '156412'
        }];
        if(sql.includes('rows_24h')) return [{
            rows_24h: '2', amount_24h: '100.5', rows_7d: '5', amount_7d: '900.25'
        }];
        if(sql.startsWith('SELECT id, pubkey FROM index_pubkeys'))
            return (args || []).map(id => ({ id, pubkey: pubkey(id) }));
        if(sql.includes('XChain_Hub`.validator_capabilities')) return capabilities;
        if(sql.includes('XChain_Hub`.validators')) return validators;
        throw new Error('unexpected statement: ' + sql);
    });
    return db;
}
function calls(db){
    return db.doQuery.getCalls().map(call => ({
        text: flat(call.args[1]), args: call.args[2] || []
    }));
}
function expectedBody(){
    return {
        tip: 165028,
        stake_rows: {
            rows: 19, valid_rows: 18, invalid_rows: 1,
            invalid_by_status: [{ status: 'invalid: insufficient funds (STAKE)', rows: 1 }]
        },
        valid: {
            rows: 18, active_rows: 12, pending_rows: 0, deactivated_rows: 6,
            signing_keys: 9, active_signing_keys: 7, stakers: 13,
            active_stake: '250110.00000000', valid_stake: '400110.00000000',
            new_stake_rows: 13, top_up_rows: 5, latest_deactivation_block: 164500,
            newest_stake: { block_index: 164990, timestamp: 1796400000 },
            newest_join: { block_index: 164900, timestamp: 1796300000 },
            last_24h: { rows: 2, amount: '100.50000000' },
            last_7d: { rows: 5, amount: '900.25000000' }
        },
        attestations: {
            validators: 9, fulfilled: 101, missed: 4, slashed: 1,
            last_updated_block: 165020, quality_min: '0.8123', quality_max: '0.9988'
        },
        unstakes: {
            rows: 7, completed_rows: 6, cooling_rows: 0, invalid_rows: 1, other_rows: 0,
            completed_amount: '150000.00000000', cooling_amount: '0.00000000',
            next_release_block: null, latest_release_block: 156412
        },
        series: {
            months: [
                ['2026-01', 1767225600, 0, 0], ['2026-02', 1769904000, 0, 0],
                ['2026-03', 1772323200, 0, 0], ['2026-04', 1775001600, 0, 0],
                ['2026-05', 1777593600, 0, 0], ['2026-06', 1780272000, 0, 0],
                ['2026-07', 1782864000, 0, 0], ['2026-08', 1785542400, 6, 1],
                ['2026-09', 1788220800, 12, 5], ['2026-10', 1790812800, 1, 1],
                ['2026-11', 1793491200, 0, 0], ['2026-12', 1796083200, 0, 0]
            ].map(row => ({ month: row[0], start_time: row[1], stakes: row[2], unstakes: row[3] }))
        },
        hub_status: {
            rows: { active: 11, peered: 2, unregistered: 5, other: 0 },
            active_rows: { active: 10, peered: 0, unregistered: 2, other: 0 }
        },
        capabilities: {
            keys: 9, rows: 45, qualified_rows: 30,
            keys_all_qualified: 6, keys_none_qualified: 3,
            by_capability: CAPABILITIES.map(capability => ({
                capability, keys: 9, qualified_keys: 6
            }))
        },
        counting: []
    };
}

describe('getStakingSummary response', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });
    it('folds the counters and bounded seeks into the exact summary shape', async function(){
        const db = makeDb();
        const registry = sinon.stub(db, 'getFederationRegistry').resolves(registryMap());
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body, expectedBody());
        const counterCall = calls(db).find(call => call.text.startsWith('SELECT scope, bucket, value'));
        assert.deepStrictEqual(counterCall.args.slice(-4),
            ['stake_month', '2026-01', 'unstake_month', '2026-01']);
        assert.strictEqual(registry.callCount, 1);
        assert.strictEqual(registry.firstCall.args[1].length, 45);
    });
    it('nulls both hub sections when both hub sources are unknown', async function(){
        const db = makeDb({ hubOperational: false, coLocated: false });
        const capabilities = sinon.spy(db, 'federationCapabilityRows');
        const [body] = await db.getStakingSummary(config());
        assert.strictEqual(body.hub_status, null);
        assert.strictEqual(body.capabilities, null);
        assert.strictEqual(capabilities.callCount, 1);
        assert.strictEqual(db.doQuery.callCount, 6);
    });
    it('orders known capabilities first and additional capabilities alphabetically', async function(){
        const names = ['zeta', 'price', 'full_node', 'alpha'];
        const db = makeDb({ capabilities: capabilityRows(2, names) });
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body.capabilities.by_capability.map(row => row.capability),
            ['full_node', 'price', 'alpha', 'zeta']);
    });
});

describe('getStakingSummary response', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });
    it('answers null attestations when no validator total or attest bucket exists', async function(){
        const db = makeDb({ withAttest: false });
        const [body] = await db.getStakingSummary(config());
        assert.strictEqual(body.attestations, null);
        assert.strictEqual(body.valid.stakers, 13);
    });
    it('folds cooling unstakes and selects the next release block', async function(){
        const counters = counterRows();
        counters.push(
            { scope: 'unstake_rows', bucket: 'valid', value: '1', last_index: '165028' },
            { scope: 'unstake_rows', bucket: 'pending', value: '1', last_index: '165028' },
            { scope: 'unstake_amount', bucket: 'valid', value: '20', last_index: '165028' },
            { scope: 'unstake_amount', bucket: 'pending', value: '5.5', last_index: '165028' });
        const db = makeDb({ counters, seeks: {
            newest_stake_block: '164990', newest_stake_time: '1796400000',
            newest_join_block: '164900', newest_join_time: '1796300000',
            latest_deactivation_block: '164500', last_attestation_block: '165020',
            next_release_block: '165500', latest_release_block: '156412'
        } });
        const [body] = await db.getStakingSummary(config());
        assert.strictEqual(body.unstakes.rows, 9);
        assert.strictEqual(body.unstakes.cooling_rows, 2);
        assert.strictEqual(body.unstakes.cooling_amount, '25.50000000');
        assert.strictEqual(body.unstakes.next_release_block, 165500);
        assert.strictEqual(body.valid.stakers, 13);
    });
});

describe('getStakingSummary response', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });
    it('orders invalid statuses and preserves null quality and newest seek results', async function(){
        const counters = counterRows();
        counters.find(row => row.scope === 'stake_rows' && row.bucket === 'all').value = '24';
        counters.push(
            { scope: 'stake_status', bucket: 'invalid: z', value: '2', last_index: '165028' },
            { scope: 'stake_status', bucket: 'invalid: a', value: '3', last_index: '165028' });
        const db = makeDb({ counters, quality: [], seeks: {
            newest_stake_block: null, newest_join_block: null,
            latest_deactivation_block: null, last_attestation_block: null
        } });
        const [body] = await db.getStakingSummary(config());
        assert.strictEqual(body.stake_rows.invalid_rows, 6);
        assert.deepStrictEqual(body.stake_rows.invalid_by_status.map(row => row.status),
            ['invalid: a', 'invalid: z', 'invalid: insufficient funds (STAKE)']);
        assert.strictEqual(body.valid.latest_deactivation_block, null);
        assert.strictEqual(body.valid.newest_stake, null);
        assert.strictEqual(body.valid.newest_join, null);
        assert.strictEqual(body.attestations.quality_min, null);
        assert.strictEqual(body.attestations.quality_max, null);
    });
    it('measures both windows from the tip block time', async function(){
        const db = makeDb();
        await db.getStakingSummary(config());
        const windowCall = calls(db).find(call => call.text.includes('rows_24h'));
        assert.deepStrictEqual(windowCall.args, [1796428800 - 86400, 1796428800 - 604800]);
        assert.match(windowCall.text, /WHERE m\.block_index >= bounds\.week_from/);
    });
});

describe('getStakingSummary statement plan', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });
    it('exports a class-body descriptor with its name and arity intact', function(){
        const descriptor = Object.getOwnPropertyDescriptor(summaryMethods, 'getStakingSummary');
        assert.strictEqual(typeof Database.prototype.getStakingSummary, 'function');
        assert.strictEqual(typeof descriptor.value, 'function');
        assert.strictEqual(descriptor.value.name, 'getStakingSummary');
        assert.strictEqual(descriptor.value.length, 1);
        assert.strictEqual(descriptor.enumerable, false);
        assert.strictEqual(descriptor.writable, true);
        assert.strictEqual(descriptor.configurable, true);
    });
    it('runs the same five statements at three and sixty signing keys', async function(){
        const statementCounts = [];
        for(const [signingKeys, unstakeStates] of [[3, 1], [60, 8]]){
            const db = makeDb({ signingKeys, unstakeStates });
            const [body] = await db.getStakingSummary(config());
            assert.strictEqual(body.valid.signing_keys, signingKeys);
            assert.strictEqual(body.stake_rows.rows, 19);
            assert.strictEqual(body.valid.rows, 18);
            assert.strictEqual(body.valid.stakers, 13);
            assert.strictEqual(body.unstakes.rows, 7);
            assert.strictEqual(db.doQuery.callCount, 6);
            statementCounts.push(db.doQuery.callCount);
        }
        assert.deepStrictEqual(statementCounts, [6, 6]);
    });
    it('reads each co-located hub table once with a constant statement count', async function(){
        for(const keys of [1, 10]){
            const db = makeDb({ hubOperational: false, capabilities: capabilityRows(keys) });
            await db.getStakingSummary(config());
            const text = calls(db).map(call => call.text);
            assert.strictEqual(text.filter(sql => sql.includes('.validator_capabilities')).length, 1);
            assert.strictEqual(text.filter(sql => sql.includes('.validators')).length, 1);
            assert.strictEqual(db.doQuery.callCount, 8);
        }
    });
});

describe('getStakingSummary statement plan', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });
    it('uses only counters, index walks, indexed predicates and the attestation max seek', async function(){
        const db = makeDb({ signingKeys: 60 });
        await db.getStakingSummary(config());
        const text = calls(db).map(call => call.text).join('\n');
        assert.strictEqual((text.match(/FROM unstakes u FORCE INDEX \(status_cooldown\)/g) || []).length, 2);
        assert.match(text, /MIN\(u\.cooldown_end_block\).*us\.status IN \('valid','pending'\)/);
        assert.match(text, /MAX\(u\.cooldown_end_block\).*us\.status='completed'/);
        assert.strictEqual((text.match(/FROM stakes s/g) || []).length, 3);
        assert.match(text, /FROM stakes s INNER JOIN blocks b .* ORDER BY s\.action_index DESC LIMIT 1/);
        assert.match(text, /FROM stakes s INNER JOIN blocks b .* WHERE s\.version=1 .* LIMIT 1/);
        assert.match(text, /FROM stakes s WHERE s\.deactivation_block <= \?/);
        assert.match(text, /FROM stakes m .* WHERE m\.block_index >= bounds\.week_from/);
        assert.strictEqual((text.match(/FROM attest_validator_stats/g) || []).length, 1);
        assert.match(text, /SELECT MAX\(a\.last_updated_block\) FROM attest_validator_stats a/);
        assert.doesNotMatch(text, /FROM unstakes (?!u FORCE INDEX \(status_cooldown\))/);
        assert.match(text, /FROM index_pubkeys WHERE id IN \(/);
        assert.doesNotMatch(text, /GROUP BY[^\n]*stakes|FROM stakes[^\n]*GROUP BY/);
    });
    it('reads each ready-plan statement exactly once and in plan order', async function(){
        const db = makeDb();
        await db.getStakingSummary(config());
        const text = calls(db).map(call => call.text);
        assert.match(text[0], /FROM blocks b/);
        assert.match(text[1], /FROM stats_counts WHERE/);
        assert.match(text[2], /UNION ALL/);
        assert.match(text[3], /newest_stake_block/);
        assert.match(text[4], /rows_24h/);
        assert.match(text[5], /FROM index_pubkeys WHERE id IN/);
    });
});

describe('getStakingSummary readiness', function(){
    it('nulls every staking section and skips its statements while counting', async function(){
        readiness = { ready: { staking: false }, counting: ['staking'] };
        const db = makeDb();
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body, {
            tip: 165028, stake_rows: null, valid: null,
            attestations: null, unstakes: null, series: null,
            hub_status: null, capabilities: null,
            counting: ['staking']
        });
        assert.strictEqual(db.doQuery.callCount, 1);
        assert.doesNotMatch(calls(db)[0].text,
            /stats_counts|stakes|attest_validator_stats|index_pubkeys|validator_capabilities|validators/);
        assert.strictEqual(db.explorer.hubOperational.getValidatorCapabilities.callCount, 0);
        assert.strictEqual(db.explorer.hubOperational.getFederationValidators.callCount, 0);
    });
    it('returns an empty counting list when the family is ready', async function(){
        readiness = { ready: { staking: true }, counting: [] };
        const db = makeDb();
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body.counting, []);
    });
});
