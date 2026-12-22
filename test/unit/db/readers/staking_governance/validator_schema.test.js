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
 * XChain Explorer - checkpoint.validators_name schema selection
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub, getFullConfig } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

const HUB = 'Fixture_Hub';
const VALIDATOR_HUB = 'fixture_validator_hub';
const KEY = 'aa'.repeat(32);

// Build a database through the real pool setup, with BTC carrying the given
// validators_name and TBTC carrying none.
async function setupDb(validatorsName, telemetryName){
    const config = getFullConfig();
    const server = { db_host: '127.0.0.1', db_port: 3306, user: 'root', pass: 'pass' };
    const block = name => ({ ...server, name });
    for(const network of ['mainnet', 'testnet']){
        config.BTC[network] = { ...config.BTC[network], database: {
            indexer: block('Fixture_Indexer_' + network),
            decoder: block('Fixture_Decoder_' + network),
            checkpoint: block(HUB)
        } };
    }
    if(validatorsName !== undefined)
        config.BTC.mainnet.database.checkpoint.validators_name = validatorsName;
    if(telemetryName !== undefined)
        config.BTC.mainnet.database.checkpoint.telemetry_name = telemetryName;
    const configInfo = createConfigInfoStub(config);
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    await db.setupConnectionPools();
    db.doQuery = sinon.stub().resolves([]);
    return db;
}

// Run the four validator reads and return the statement each one issued.
async function validatorStatements(db, coin){
    const config = makeConfig({ coin, data: { method: 'getValidatorCapabilities' } });
    const [list, , count] = await db.getValidatorCapabilities(config);
    await db.validatorCapabilityRows(config, KEY, 10);
    await db.federationCapabilityRows(config, null);
    await db.getFederationRegistry(config, []);
    const direct = db.doQuery.getCalls().map(call => call.args[1]);
    assert.strictEqual(direct.length, 3);
    return [list, count, ...direct];
}

function assertSchema(statements, schema){
    const other = schema === HUB ? VALIDATOR_HUB : HUB;
    for(const sql of statements){
        assert.ok(sql.includes('`' + schema + '`.validator'), sql);
        assert.ok(!sql.includes('`' + other + '`'), sql);
    }
}

describe('checkpoint.validators_name on the validator reads', function(){
    it('reads validators and validator_capabilities from the named schema when set', async function(){
        const db = await setupDb(VALIDATOR_HUB);
        assertSchema(await validatorStatements(db, 'BTC'), VALIDATOR_HUB);
    });
    for(const [label, value] of [['absent', undefined], ['null', null], ['empty', '']]){
        it('keeps the validator reads on checkpoint.name when the field is ' + label, async function(){
            const db = await setupDb(value);
            assertSchema(await validatorStatements(db, 'BTC'), HUB);
        });
    }
    it('leaves a coin without the field on checkpoint.name while a sibling sets it', async function(){
        const db = await setupDb(VALIDATOR_HUB);
        assertSchema(await validatorStatements(db, 'TBTC'), HUB);
    });
    it('refuses an unsafe name instead of falling back to checkpoint.name', async function(){
        const db = await setupDb('bad name; DROP');
        const config = makeConfig({ data: { method: 'getValidatorCapabilities' } });
        await assert.rejects(db.getValidatorCapabilities(config), /validators_name/);
        await assert.rejects(db.validatorCapabilityRows(config, KEY, 10), /validators_name/);
        assert.strictEqual(await db.federationCapabilityRows(config, null), null);
        assert.strictEqual(await db.getFederationRegistry(config, null), null);
        assert.strictEqual(db.doQuery.callCount, 0);
    });
});

describe('checkpoint.telemetry_name on telemetry reads', function(){
    it('reads telemetry_pings from the named schema when set', async function(){
        const db = await setupDb(undefined, 'fixture_box_hub');
        const [query, , count] = await db.getTelemetryPings(
            makeConfig({ data: { method: 'getTelemetryPings' } }));
        for(const sql of [query, count]){
            assert.ok(sql.includes('`fixture_box_hub`.telemetry_pings'), sql);
            assert.ok(!sql.includes('`' + HUB + '`.telemetry_pings'), sql);
        }
    });
    it('falls back to checkpoint.name when telemetry_name is unset', async function(){
        const db = await setupDb();
        const [query, , count] = await db.getTelemetryPings(
            makeConfig({ data: { method: 'getTelemetryPings' } }));
        for(const sql of [query, count]) assert.ok(sql.includes('`' + HUB + '`.telemetry_pings'), sql);
    });
    it('refuses an unsafe telemetry_name instead of falling back', async function(){
        const db = await setupDb(undefined, 'bad name; DROP');
        await assert.rejects(db.getTelemetryPings(
            makeConfig({ data: { method: 'getTelemetryPings' } })), /telemetry_name/);
        assert.strictEqual(db.doQuery.callCount, 0);
    });
});

describe('checkpoint.validators_name on every other hub read', function(){
    it('keeps the other hub tables on checkpoint.name', async function(){
        const db = await setupDb(VALIDATOR_HUB);
        for(const method of ['getGovernanceProposals', 'getGovernanceVotes', 'getSlashProposals',
            'getReorgs', 'getPeers', 'getConsensusState', 'getConfigs', 'getTelemetryPings']){
            const [query, , count] = await db[method](makeConfig({ data: { method } }));
            for(const sql of [query, count]){
                assert.ok(sql.includes('`' + HUB + '`.'), method + ': ' + sql);
                assert.ok(!sql.includes(VALIDATOR_HUB), method + ': ' + sql);
            }
        }
    });
    it('keeps every mirror source on checkpoint.name', async function(){
        const db = await setupDb(VALIDATOR_HUB);
        const config = makeConfig();
        const sources = [
            db.checkpointSource(config), db.matchSource(config), db.attestationResponseSource(config),
            db.oracleMirrorSource(config, 'price_snapshots'), db.bridgeTransferSource(config),
            db.bridgeSnapshotSource(config, 'policy_snapshots')
        ];
        for(const source of sources){
            assert.ok(source.table.startsWith('`' + HUB + '`.'), source.table);
            assert.ok(!JSON.stringify(source).includes(VALIDATOR_HUB));
        }
    });
});
