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

function counterRows(signingKeys = 8, withAttest = true){
    const rows = [
        ['stake_rows', 'all', '19'], ['stake_rows', 'active', '12'],
        ['stake_rows', 'pending', '0'], ['stake_rows', 'deactivated', '6'],
        ['stake_amount', 'active', '250110'], ['stake_amount', 'pending', '0'],
        ['stake_amount', 'deactivated', '150000'], ['stake_status', 'valid', '18'],
        ['stake_status', 'invalid: insufficient funds (STAKE)', '1'],
        ['stake_version', '1', '13'], ['stake_version', '2', '5'],
        ['total', 'stake_signing_keys', String(signingKeys)],
        ['total', 'stake_active_signing_keys', '7'], ['total', 'stakers', '13']
    ];
    if(withAttest) rows.push(
        ['total', 'attest_validators', '9'], ['attest', 'fulfilled', '101'],
        ['attest', 'missed', '4'], ['attest', 'slashed', '1']);
    return rows.map(row => ({ scope: row[0], bucket: row[1], value: row[2], last_index: '165028' }));
}

function makeDb(options = {}){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getStakingSummary',
        Object.getOwnPropertyDescriptor(summaryMethods, 'getStakingSummary'));
    const counters = options.counters || counterRows(options.signingKeys || 8, options.withAttest !== false);
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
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
            last_attestation_block: options.withAttest === false ? null : '165020'
        }];
        if(sql.includes('rows_24h')) return [{
            rows_24h: '2', amount_24h: '100.5', rows_7d: '5', amount_7d: '900.25'
        }];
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
            signing_keys: 8, active_signing_keys: 7, stakers: 13,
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
        counting: []
    };
}

describe('getStakingSummary response', function(){
    beforeEach(function(){ readiness = { ready: { staking: true }, counting: [] }; });

    it('folds the counters and bounded seeks into the exact summary shape', async function(){
        const db = makeDb();
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body, expectedBody());
    });

    it('answers null attestations when no validator total or attest bucket exists', async function(){
        const db = makeDb({ withAttest: false });
        const [body] = await db.getStakingSummary(config());
        assert.strictEqual(body.attestations, null);
        assert.strictEqual(body.valid.stakers, 13);
    });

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
        const plans = [];
        for(const signingKeys of [3, 60]){
            const db = makeDb({ signingKeys });
            const [body] = await db.getStakingSummary(config());
            assert.strictEqual(body.valid.signing_keys, signingKeys);
            assert.strictEqual(db.doQuery.callCount, 5);
            plans.push(calls(db).map(call => call.text));
        }
        assert.deepStrictEqual(plans[0], plans[1]);
    });

    it('uses only counters, index walks, indexed predicates and the attestation max seek', async function(){
        const db = makeDb({ signingKeys: 60 });
        await db.getStakingSummary(config());
        const text = calls(db).map(call => call.text).join('\n');
        assert.doesNotMatch(text, /FROM unstakes\b/);
        assert.strictEqual((text.match(/FROM stakes s/g) || []).length, 3);
        assert.match(text, /FROM stakes s INNER JOIN blocks b .* ORDER BY s\.action_index DESC LIMIT 1/);
        assert.match(text, /FROM stakes s INNER JOIN blocks b .* WHERE s\.version=1 .* LIMIT 1/);
        assert.match(text, /FROM stakes s WHERE s\.deactivation_block <= \?/);
        assert.match(text, /FROM stakes m .* WHERE m\.block_index >= bounds\.week_from/);
        assert.strictEqual((text.match(/FROM attest_validator_stats/g) || []).length, 1);
        assert.match(text, /SELECT MAX\(a\.last_updated_block\) FROM attest_validator_stats a/);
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
    });
});

describe('getStakingSummary readiness', function(){
    it('nulls every staking section and skips its statements while counting', async function(){
        readiness = { ready: { staking: false }, counting: ['staking'] };
        const db = makeDb();
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body, {
            tip: 165028, stake_rows: null, valid: null,
            attestations: null, counting: ['staking']
        });
        assert.strictEqual(db.doQuery.callCount, 1);
        assert.doesNotMatch(calls(db)[0].text, /stats_counts|stakes|attest_validator_stats/);
    });

    it('returns an empty counting list when the family is ready', async function(){
        readiness = { ready: { staking: true }, counting: [] };
        const db = makeDb();
        const [body] = await db.getStakingSummary(config());
        assert.deepStrictEqual(body.counting, []);
    });
});
