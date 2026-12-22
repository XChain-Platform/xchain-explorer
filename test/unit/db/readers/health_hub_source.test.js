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
 * XChain Explorer - hub-source health
 *
 ********************************************************************/

'use strict';

const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');
const Utility = require('../../../../src/lib/utility.js');
const DecoderConnector = require('../../../../src/connectors/decoder.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', {
        mariadb: { createPool: () => ({}) }
    })
});

const NOW = 2000000000;
const DECODER_ENV_KEYS = [
    'DECODER_API_URL', 'DECODER_API_URL_BTC_MAINNET',
    'DECODER_API_URL_BTC_TESTNET', 'DECODER_API_URL_BTC_REGTEST'
];
let savedDecoderEnv;

function makeDb(entries){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    db.checkpointDb = {};
    db.pools = {};
    const sharedPool = {};
    for(const entry of entries) db.checkpointDb[entry.coin] = {
        name: entry.schema || 'Hub_A', chain: entry.chain, network: entry.network || 'mainnet'
    };
    for(const entry of entries)
        db.pools[entry.coin] = { pool: entry.pool || sharedPool, config: {} };
    return db;
}

function answer(db, checkpointRows, priceTime){
    return sinon.stub(db, 'doQuery').callsFake(async (config, sql) => {
        if(sql.includes('.state_checkpoints')) return checkpointRows;
        if(sql.includes('.price_snapshots')) return [{ newest_price_time: priceTime }];
        throw new Error('unexpected query: ' + sql);
    });
}

beforeEach(function(){
    savedDecoderEnv = {};
    for(const key of DECODER_ENV_KEYS){
        savedDecoderEnv[key] = process.env[key];
        delete process.env[key];
    }
});

afterEach(function(){
    sinon.restore();
    delete process.env.EXPLORER_HUB_SOURCE_MAX_AGE_S;
    delete process.env.EXPLORER_HUB_SOURCE_MAX_AGE_S_DOGE;
    delete process.env.EXPLORER_HUB_PRICE_MAX_AGE_S;
    for(const key of DECODER_ENV_KEYS){
        if(savedDecoderEnv[key] === undefined) delete process.env[key];
        else process.env[key] = savedDecoderEnv[key];
    }
});

describe('hub-source health checkpoint ages', function(){
    it('reports both sources ok inside their age margins', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        answer(db, [{ chain: 'BTC', network: 'mainnet', newest_block: 94,
            newest_checkpoint_time: NOW - 3600 }], NOW - 600);
        expect(await db.getHubSourceHealth(['BTC'], NOW)).to.deep.equal({
            hub_source: { BTC: 'ok' }, hub_price: { BTC: 'ok' }, health: 'ok'
        });
    });

    it('reports an empty checkpoint source and degrades overall health', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        answer(db, [], NOW - 600);
        expect(await db.getHubSourceHealth(['BTC'], NOW)).to.deep.equal({
            hub_source: { BTC: 'empty' }, hub_price: { BTC: 'ok' }, health: 'degraded'
        });
    });

    it('reports a fresh DOGE checkpoint ok despite a 76-block gap', async function(){
        const db = makeDb([{ coin: 'DOGE', chain: 'DOGE' }]);
        answer(db, [{ chain: 'DOGE', network: 'mainnet', newest_block: 6506484,
            newest_checkpoint_time: NOW - 3600 }], NOW - 600);
        const result = await db.getHubSourceHealth(['DOGE'], NOW);
        expect(6506560 - 6506484).to.equal(76);
        expect(result.hub_source.DOGE).to.equal('ok');
        expect(result.health).to.equal('ok');
    });

    it('reports a checkpoint source stale when its newest row is over three hours old', async function(){
        const db = makeDb([{ coin: 'DOGE', chain: 'DOGE' }]);
        answer(db, [{ chain: 'DOGE', network: 'mainnet', newest_block: 6506484,
            newest_checkpoint_time: NOW - 10801 }], NOW - 600);
        const result = await db.getHubSourceHealth(['DOGE'], NOW);
        expect(result.hub_source.DOGE).to.equal('stale');
        expect(result.health).to.equal('degraded');
    });
});

describe('hub-source health price freshness', function(){
    it('reports finalized prices stale beyond 1200 seconds', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        answer(db, [{ chain: 'BTC', network: 'mainnet', newest_block: 100,
            newest_checkpoint_time: NOW - 600 }], NOW - 1201);
        const result = await db.getHubSourceHealth(['BTC'], NOW);
        expect(result.hub_price.BTC).to.equal('stale');
        expect(result.health).to.equal('degraded');
    });

    it('reports no finalized price round as none without degrading mainnet', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        answer(db, [{ chain: 'BTC', network: 'mainnet', newest_block: 100,
            newest_checkpoint_time: NOW - 600 }], null);
        const result = await db.getHubSourceHealth(['BTC'], NOW);
        expect(result.hub_price.BTC).to.equal('none');
        expect(result.health).to.equal('ok');
    });

    it('does not judge testnet price freshness when no round has finalized', async function(){
        const db = makeDb([{ coin: 'TBTC', chain: 'BTC', network: 'testnet' }]);
        answer(db, [{ chain: 'BTC', network: 'testnet', newest_block: 100,
            newest_checkpoint_time: NOW - 600 }], null);
        const result = await db.getHubSourceHealth(['TBTC'], NOW);
        expect(result.hub_price.TBTC).to.equal('none');
        expect(result.health).to.equal('ok');
    });
});

describe('hub-source health read failures and thresholds', function(){
    it('reports a rejected read unavailable and warns once across two rebuilds', async function(){
        const connection = {
            query: sinon.stub().callsFake(async sql => {
                if(sql.includes('.state_checkpoints')) throw new Error('table missing');
                return [{ newest_price_time: NOW - 600 }];
            }),
            release: sinon.spy()
        };
        const pool = { getConnection: sinon.stub().resolves(connection) };
        const db = makeDb([{ coin: 'BTC', chain: 'BTC', pool }]);
        const warning = sinon.spy(console, 'warn');
        const error = sinon.spy(console, 'error');
        for(let i = 0; i < 2; i++){
            const result = await db.getHubSourceHealth(['BTC'], NOW);
            expect(result.hub_source.BTC).to.equal('unavailable');
            expect(result.health).to.equal('degraded');
        }
        expect(connection.query.callCount).to.equal(4);
        expect(warning.callCount).to.equal(1);
        expect(warning.firstCall.args[0]).to.include('HUB_SOURCE_READ_STATE_CHANGED');
        expect(error.callCount).to.equal(0);
    });

    it('keeps a price read failure separate from checkpoint staleness', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        sinon.stub(db, 'doQuery').callsFake(async (config, sql) => {
            if(sql.includes('.state_checkpoints')) return [{
                chain: 'BTC', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600
            }];
            throw new Error('price read failed');
        });
        const result = await db.getHubSourceHealth(['BTC'], NOW);
        expect(result.hub_source.BTC).to.equal('ok');
        expect(result.hub_price.BTC).to.equal('unavailable');
    });

    it('uses the configured checkpoint and price thresholds', async function(){
        process.env.EXPLORER_HUB_SOURCE_MAX_AGE_S_DOGE = '14400';
        process.env.EXPLORER_HUB_PRICE_MAX_AGE_S = '1800';
        const db = makeDb([{ coin: 'DOGE', chain: 'DOGE' }]);
        answer(db, [{ chain: 'DOGE', network: 'mainnet', newest_block: 80,
            newest_checkpoint_time: NOW - 14000 }], NOW - 1700);
        const result = await db.getHubSourceHealth(['DOGE'], NOW);
        expect(result.hub_source.DOGE).to.equal('ok');
        expect(result.hub_price.DOGE).to.equal('ok');
    });
});

describe('hub-source health read counts', function(){
    for(const count of [1, 3]){
        it('uses two table reads for ' + count + ' coin' + (count === 1 ? '' : 's') +
            ' sharing one schema', async function(){
            const all = [
                { coin: 'BTC', chain: 'BTC' },
                { coin: 'LTC', chain: 'LTC' },
                { coin: 'DOGE', chain: 'DOGE' }
            ].slice(0, count);
            const db = makeDb(all);
            const query = answer(db, all.map(({ chain }) =>
                ({ chain, network: 'mainnet', newest_block: 100,
                    newest_checkpoint_time: NOW - 600 })), NOW - 600);
            await db.getHubSourceHealth(all.map(({ coin }) => coin), NOW);
            expect(query.callCount).to.equal(2);
        });
    }

    it('uses the two-read floor for each distinct pool and schema', async function(){
        const db = makeDb([
            { coin: 'BTC', chain: 'BTC', schema: 'Hub_A' },
            { coin: 'LTC', chain: 'LTC', schema: 'Hub_B' },
            { coin: 'DOGE', chain: 'DOGE', schema: 'Hub_B' }
        ]);
        const query = answer(db, [
            { chain: 'BTC', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600 },
            { chain: 'LTC', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600 },
            { chain: 'DOGE', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600 }
        ], NOW - 600);
        await db.getHubSourceHealth(['BTC', 'LTC', 'DOGE'], NOW);
        expect(query.callCount).to.equal(4);
    });
});

describe('hub-source health pool grouping and SQL shape', function(){
    it('reads the same schema once per distinct pool', async function(){
        const firstPool = {}, secondPool = {};
        const db = makeDb([
            { coin: 'BTC', chain: 'BTC', pool: firstPool },
            { coin: 'LTC', chain: 'LTC', pool: secondPool }
        ]);
        const query = answer(db, [
            { chain: 'BTC', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600 },
            { chain: 'LTC', network: 'mainnet', newest_block: 100,
                newest_checkpoint_time: NOW - 600 }
        ], NOW - 600);
        await db.getHubSourceHealth(['BTC', 'LTC'], NOW);
        expect(query.callCount).to.equal(4);
        expect(query.getCall(0).args[0].coin).to.equal('BTC');
        expect(query.getCall(2).args[0].coin).to.equal('LTC');
    });

    it('uses index-friendly timestamp aggregation in both queries', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        const query = answer(db, [], null);
        await db.getHubSourceHealth(['BTC'], NOW);
        const sql = query.getCalls().map(call => call.args[1]);
        expect(sql[0]).to.include('UNIX_TIMESTAMP(MAX(created_at))');
        expect(sql[1]).to.include('UNIX_TIMESTAMP(MAX(created_at))');
        expect(sql.join('\n')).to.not.include('MAX(UNIX_TIMESTAMP(created_at))');
    });
});

describe('hub-source health in getStatus', function(){
    it('does not judge an unconfigured regtest decoder or issue an error log', async function(){
        const db = makeDb([{ coin: 'RBTC', chain: 'BTC', network: 'regtest' }]);
        db.statusCoinDeadlineMs = 50;
        db.decoderApiUrl = {};
        sinon.stub(db, 'getMaxBlockIndex').resolves(100);
        sinon.stub(db, 'getMaxBlockTime').resolves(Math.floor(Date.now() / 1000));
        sinon.stub(db, 'getDecoderTip').resolves(100);
        sinon.stub(db, 'getReplicaHaltStatus').resolves(null);
        const query = sinon.stub(db, 'doQuery').rejects(new Error('state_checkpoints missing'));
        const error = sinon.spy(console, 'error');
        const [status] = await db.getStatus({});
        expect(status.decoder_health.RBTC).to.equal('unconfigured');
        expect(status.hub_source).to.deep.equal({});
        expect(status.hub_price).to.deep.equal({});
        expect(status.health).to.equal('ok');
        expect(query.callCount).to.equal(0);
        expect(error.callCount).to.equal(0);
    });

    it('returns a hung schema unavailable within the status deadline', async function(){
        const db = makeDb([{ coin: 'BTC', chain: 'BTC' }]);
        db.statusCoinDeadlineMs = 50;
        db.decoderApiUrl = { BTC: 'http://127.0.0.1:1' };
        sinon.stub(db, 'getMaxBlockIndex').resolves(100);
        sinon.stub(db, 'getMaxBlockTime').resolves(Math.floor(Date.now() / 1000));
        sinon.stub(db, 'getDecoderTip').resolves(100);
        sinon.stub(db, 'getReplicaHaltStatus').resolves(null);
        sinon.stub(DecoderConnector.prototype, 'health').resolves({
            status: 'healthy', chainTipBlock: 100, lag_blocks: 0
        });
        sinon.stub(db, 'doQuery').returns(new Promise(() => {}));
        const started = Date.now();
        const [status] = await db.getStatus({});
        expect(Date.now() - started).to.be.below(500);
        expect(status.hub_source.BTC).to.equal('unavailable');
        expect(status.hub_price.BTC).to.equal('unavailable');
        expect(status.health).to.equal('degraded');
    });

    it('publishes the degraded verdict through getStatus', async function(){
        const db = makeDb([]);
        sinon.stub(db, 'getHubSourceHealth').resolves({
            hub_source: { BTC: 'empty' }, hub_price: { BTC: 'stale' }, health: 'degraded'
        });
        const [status] = await db.getStatus({ coin: 'BTC', data: {} });
        expect(status.health).to.equal('degraded');
        expect(status.hub_source.BTC).to.equal('empty');
        expect(status.hub_price.BTC).to.equal('stale');
    });
});
