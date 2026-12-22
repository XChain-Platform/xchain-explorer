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
 * XChain Explorer - staking summary capability counting
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});
const summaryMethods = proxyquire(
    '../../../../../src/db/readers/staking_governance/staking_summary.js', {
        '../../stats_read_model.js': {
            statsReadiness: async () => ({ ready: { staking: true }, counting: [] })
        }
    });

const LIVE = ['attestation', 'oracle_publish', 'cross_chain', 'price'];

function capabilityRow(id, capability, flags){
    return {
        signing_pubkey: 'validator-key-' + id, capability,
        qualified: 1, self_test_ok: 1, enabled: 1, ...flags
    };
}

// Build five validators with four capabilities on and full_node off, where the hub
// serving the rows still marks its own disabled full_node row qualified.
function fleetRows(){
    const rows = [];
    for(let id = 1; id <= 5; id += 1){
        for(const capability of LIVE) rows.push(capabilityRow(id, capability));
        rows.push(capabilityRow(id, 'full_node',
            { qualified: id === 1 ? 1 : 0, self_test_ok: 0, enabled: 0 }));
    }
    return rows;
}

// Serve the capability rows from the validator schema alone, so a read of the
// other hub schema fails the test.
function makeDb(rows){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    db.checkpointDb = { BTC: {
        name: 'Fixture_Hub', validatorsName: 'fixture_validator_hub', chain: 'BTC', network: 'mainnet'
    } };
    Object.defineProperty(db, 'getStakingSummary',
        Object.getOwnPropertyDescriptor(summaryMethods, 'getStakingSummary'));
    db.doQuery = async (config, query, args) => {
        const sql = String(query);
        assert.ok(!sql.includes('Fixture_Hub'), sql);
        if(sql.includes('`fixture_validator_hub`.validator_capabilities')) return rows;
        if(sql.includes('`fixture_validator_hub`.validators')) return [];
        if(sql.includes('FROM index_pubkeys'))
            return args.map(id => ({ id, pubkey: 'validator-key-' + id }));
        if(/SELECT\s+scope, bucket, value/.test(sql)) return [1, 2, 3, 4, 5].flatMap(id => [
            { scope: 'stake_key_valid', bucket: String(id), value: '1' },
            { scope: 'stake_key_active', bucket: String(id), value: '1' }
        ]);
        return [];
    };
    return db;
}

async function summary(rows){
    const [body] = await makeDb(rows).getStakingSummary(
        makeConfig({ data: { method: 'getStakingSummary' } }));
    return body;
}

describe('getStakingSummary capability counting', function(){
    it('counts 20 of 25 rows and no full node across five validators', async function(){
        const body = await summary(fleetRows());
        assert.deepStrictEqual(body.capabilities, {
            keys: 5, rows: 25, qualified_rows: 20,
            keys_all_qualified: 0, keys_none_qualified: 0,
            by_capability: ['full_node', ...LIVE].map(capability => ({
                capability, keys: 5, qualified_keys: capability === 'full_node' ? 0 : 5
            }))
        });
        assert.deepStrictEqual(body.hub_status.rows,
            { active: 5, peered: 0, unregistered: 0, other: 0 });
        assert.deepStrictEqual(body.hub_status.active_rows,
            { active: 5, peered: 0, unregistered: 0, other: 0 });
    });
    for(const flag of ['qualified', 'self_test_ok', 'enabled']){
        it('does not count a row whose ' + flag + ' flag alone is off', async function(){
            const { capabilities } = await summary([
                capabilityRow(1, 'price'), capabilityRow(2, 'price', { [flag]: 0 })
            ]);
            assert.strictEqual(capabilities.qualified_rows, 1);
            assert.strictEqual(capabilities.keys_none_qualified, 1);
            assert.deepStrictEqual(capabilities.by_capability,
                [{ capability: 'price', keys: 2, qualified_keys: 1 }]);
        });
    }
});
