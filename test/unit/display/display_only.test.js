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
 * XChain Explorer - what the display-only setting switches off, and what it leaves alone
 *
 ********************************************************************/

'use strict';

const fs         = require('fs');
const path       = require('path');
const proxyquire = require('proxyquire');
const request    = require('supertest');
const { expect } = require('chai');
const { resetPoolMaps, setNetworkPools } = require('../../../src/db/connection/pool_setup.js');
const poolMethods       = require('../../../src/db/connection/pools.js');
const DisplayMirrorView = require('../../../src/display/mirror_view.js');
const { leavesOut }     = require('../../../src/display/filters.js');
const Utility           = require('../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../fixtures/mock-config.js');
const { mockReq, mockRes }     = require('../../fixtures/mock-query-args.js');

const ON = { EXPLORER_DISPLAY_ONLY: '1' };
const PLAIN_SESSION = "SET SESSION sql_mode='STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'";

const withEnv = async (env, work) => {
    const before = {};
    for(const key of Object.keys(env)){ before[key] = process.env[key]; process.env[key] = env[key]; }
    try { return await work(); }
    finally { for(const key of Object.keys(env)) if(before[key] === undefined) delete process.env[key]; else process.env[key] = before[key]; }
};

function openedPools(env){
    const configs = [];
    const db = { configInfo: { env }, util: new Utility({}), decoderApiUrlFromConfig: () => null };
    resetPoolMaps(db);
    const entry = (name) => ({ db_host: name + '-db', db_port: 3306, user: name, pass: 'x', name });
    setNetworkPools(db, { createPool: (c) => { configs.push(c); return {}; } },
        { mainnet: { database: { indexer: entry('indexer'), decoder: entry('decoder') } } }, 'BTC', 'mainnet');
    return configs.map((c) => c.initSql);
}

// XChainExplorer.init() with its writers and readers replaced by recorders.
async function startedBy(env){
    const started = [];
    const recorder = (name) => class { start(){ started.push(name); } };
    const XChainExplorer = proxyquire('../../../src/XChainExplorer.js', {
        './mirror/sync_manager.js':     recorder('mirror writer'),
        './icons/downloader.js':        recorder('icon downloader'),
        './display/mirror_view.js':     recorder('mirror view'),
        './display/data_age.js':        { DataAge: recorder('data age') },
        './mirror/operational_cache.js': class {}
    });
    await XChainExplorer.prototype.init.call({ configInfo: { env }, db: { init: async () => {} } });
    return started;
}

describe('display-only: writers', function () {
    it('starts the mirror writer and the icon downloader only when off', async function () {
        expect(await startedBy({})).to.deep.equal(['mirror writer', 'icon downloader']);
        expect(await startedBy(ON)).to.deep.equal(['mirror view', 'data age']);
    });

    it('opens read-only sessions when on, and the unchanged statement when off', function () {
        expect(openedPools({})).to.deep.equal([PLAIN_SESSION, PLAIN_SESSION]);
        expect(openedPools(ON)).to.deep.equal([PLAIN_SESSION + ', SESSION tx_read_only=1', PLAIN_SESSION + ', SESSION tx_read_only=1']);
    });

    it('needs no hub endpoint for a mirror it does not write', function () {
        const start = (env) => poolMethods.assertCheckpointDbForServingCoins.call(
            { configInfo: { env }, pools: { RBTC: {} }, checkpointDb: { RBTC: { selfSync: true, hubUrl: '' } } });
        expect(() => start({})).to.throw(/no hub endpoint/i);
        expect(() => start(ON)).to.not.throw();
        expect(() => poolMethods.assertCheckpointDbForServingCoins.call({ configInfo: { env: ON }, pools: { RBTC: {} }, checkpointDb: {} }))
            .to.throw(/Checkpoint schema missing/);
    });
});

describe('display-only: the hub mirror view', function () {
    const view = (filled) => {
        const sql = [];
        const target = { selfSync: true, host: 'h', port: 1, name: 'mirror' };
        const db = { checkpointDb: { BTC: target, LTC: target, DOGE: { selfSync: false, name: 'x' } },
            doQuery: async (config, text) => { sql.push(text); if(filled === null) throw new Error('no table'); return [{ filled }]; } };
        return { sql, manager: new DisplayMirrorView({ db, util: {} }) };
    };

    it('claims the self-synced coins, reads once per schema and reports the lag as unknown', async function () {
        const { sql, manager } = view(1);
        await manager.start();
        expect(sql).to.have.length(1);
        expect(sql[0]).to.match(/^SELECT /);
        expect([manager.managesCoin('BTC'), manager.managesCoin('LTC'), manager.managesCoin('DOGE')]).to.deep.equal([true, true, false]);
        expect(manager.statusForCoin('BTC')).to.include({ everBootstrapped: true, mirrorLagSeconds: null });
        expect(manager.statusForCoin('DOGE')).to.equal(null);
    });

    it('refuses an empty or unreadable mirror as not bootstrapped', async function () {
        for(const filled of [0, null]){
            const { manager } = view(filled);
            await manager.start();
            expect(manager.statusForCoin('BTC')).to.include({ bootstrapDrained: false, everBootstrapped: false });
        }
    });
});

// The entry file reads .env, patches the console, installs the process logger and
// takes the exit signals; none of that may reach the suites sharing this process.
function loadEntry(){
    const kept = new Map(['SIGTERM', 'SIGINT'].map((signal) => [signal, process.listeners(signal)]));
    const { createApp } = proxyquire('../../../src/api.js', {
        'dotenv': { config: () => ({}) },
        './observability': { ...require('../../../src/observability'), patchConsole: () => {} },
        './http/api_boot/observability.js': { applyObservability: () => {} }
    });
    const release = () => {
        for(const [signal, before] of kept)
            for(const listener of process.listeners(signal))
                if(!before.includes(listener)) process.removeListener(signal, listener);
    };
    return { createApp, release };
}

// The entry's app over one reachable pool, with the given verdict on its data.
function appOf(createApp, health){
    const { app, explorer } = createApp({ hubEndpoints: null });
    explorer.db.pools = { BTC: {} };
    explorer.db.pingPool = async () => [{ 1: 1 }];
    if(health) explorer.dataAge = { health: () => health };
    return app;
}

const ping = (app) => request(app).post('/').send({ jsonrpc: '2.0', id: 1, method: 'ping' });

describe('display-only: the hub table a replica may lack', function () {
    const PATHS = ['/BTC/api/configs', '/BTC/explorer/configs', '/BTC/api/configs/BTC/coin', '/BTC/explorer/configs/core/module'];
    const app = { use(){}, get(){}, post(){}, enable(){} };
    const XChainExplorer = proxyquire('../../../src/XChainExplorer.js', { './db/index.js': class { async init(){} } });

    // The methods that reached the database for some paths, and what each path answered.
    async function asked(paths){
        const explorer = new XChainExplorer(app, createConfigInfoStub());
        const methods = [], answers = [];
        explorer.hubMirrorSync = { managesCoin: () => false, statusForCoin: () => null };
        Object.assign(explorer.db, { pools: { BTC: {} }, getMaxMethodResults: () => 100, getCoinFreshness: async () => null,
            getData: async (config) => { methods.push(config.data.method); return [[], 0]; } });
        for(const route of paths){
            const res = mockRes();
            await explorer.processRequest(mockReq(route, {}), res);
            answers.push({ status: res._status || 200, body: typeof res._body === 'string' ? JSON.parse(res._body) : res._body });
        }
        return { methods, answers };
    }

    it('on: every configs route answers 503 without a read, whatever schema the coin names', async function () {
        await withEnv(ON, async () => {
            const { methods, answers } = await asked(PATHS);
            for(const answer of answers) expect([answer.status, answer.body.code]).to.deep.equal([503, 'HUB_TABLE_NOT_ON_COPY']);
            expect(answers[0].body.error).to.include('display-only copy');
            expect(methods).to.deep.equal([]);
        });
    });

    it('on: the other hub pages are still read', async function () {
        await withEnv(ON, async () => {
            const { methods } = await asked(['/BTC/api/peers', '/BTC/api/consensus_state', '/BTC/api/telemetry_pings']);
            expect(methods).to.deep.equal(['getPeers', 'getConsensusState', 'getTelemetryPings']);
        });
    });

    it('off: every configs route reads as before', async function () {
        const { methods, answers } = await asked(PATHS);
        expect(methods).to.deep.equal(PATHS.map(() => 'getConfigs'));
        for(const answer of answers) expect(answer.status).to.equal(200);
    });

    it('is named by one reader alone, and only the gated request path calls that reader', function () {
        const root = path.join(__dirname, '../../../src');
        const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('content'));
        const holding = (pattern) => files.filter((f) => pattern.test(fs.readFileSync(path.join(root, f), 'utf8'))).map((f) => f.split(path.sep).join('/')).sort();
        expect(holding(/hubSource\([^)]*'configs'|(FROM|JOIN|\.)\s*`?configs`?\s+(m|WHERE|ORDER|LIMIT)\b/)).to.deep.equal(['db/readers/checkpoints/sync_feeds.js']);
        expect(holding(/\bgetConfigs\s*\(/)).to.deep.equal(['db/readers/checkpoints/sync_feeds.js']);
        const feeds = fs.readFileSync(path.join(root, 'db/readers/checkpoints/sync_feeds.js'), 'utf8');
        const tables = [...feeds.matchAll(/hubSource\([^)]*'(\w+)'/g)].map((m) => m[1]);
        expect(tables).to.include.members(['configs', 'consensus_state', 'p2p_peers']);
        for(const table of [...tables, 'state_checkpoints', 'telemetry_pings', 'validators', 'list_snapshots'])
            expect(leavesOut({ Replicate_Ignore_Table: 'Hub.' + table }, 'Hub'), table).to.equal(table !== 'configs');
        expect(holding(/\.getData\(/)).to.deep.equal(['db/readers/entities/home.js', 'explorer/proofs.js', 'explorer/request/load_data.js']);
    });
});

describe('display-only: the health answers', function () {
    const VERDICT = { healthy: true, fields: { copy: 'display-only', data_age_seconds: 3, max_data_age_seconds: 60 } };
    let entry;
    const build = (health) => appOf(entry.createApp, health);
    before(() => { entry = loadEntry(); });
    after(() => entry.release());

    it('off: ping carries no new field and /health is not mounted', async function () {
        const app = build();
        const answer = await ping(app);
        expect(answer.status).to.equal(200);
        expect(Object.keys(answer.body.result)).to.deep.equal(['status', 'db', 'slowRequests', 'p95_ms', 'requests_served', 'request_gate', 'websocket']);
        const unmounted = await request(app).get('/no-such-page');
        const health = await request(app).get('/health');
        expect(health.status).to.equal(unmounted.status);
        expect(health.text.replace(/health/g, 'no-such-page')).to.equal(unmounted.text);
    });

    it('on: both name the copy and its data age, 200 while healthy', async function () {
        await withEnv(ON, async () => {
            const app = build(VERDICT);
            const health = await request(app).get('/health');
            expect([health.status, health.headers['cache-control']]).to.deep.equal([200, 'no-store']);
            expect(health.body).to.deep.equal({ check: 'xchain-explorer-copy-ok', status: 'healthy', ...VERDICT.fields });
            const answer = await ping(app);
            expect(answer.status).to.equal(200);
            expect(answer.body.result).to.include({ status: 'success', ...VERDICT.fields });
        });
    });

    it('on: both answer 503 past the limit and before the first reading', async function () {
        await withEnv(ON, async () => {
            const old = { healthy: false, fields: { copy: 'display-only', data_age_seconds: 61, max_data_age_seconds: 60, reason: 'DATA_TOO_OLD' } };
            for(const [verdict, reason] of [[old, 'DATA_TOO_OLD'], [null, 'STARTING']]){
                const app = build(verdict);
                const health = await request(app).get('/health');
                expect([health.status, health.body.status, health.body.reason]).to.deep.equal([503, 'unhealthy', reason]);
                expect(health.text).to.not.include('xchain-explorer-copy-ok');
                const answer = await ping(app);
                expect([answer.status, answer.body.result.status, answer.body.result.reason]).to.deep.equal([503, 'degraded', reason]);
            }
        });
    });

    it('on: /health stays outside the per-address limit', async function () {
        await withEnv({ ...ON, EXPLORER_RATE_LIMIT_RPM: '2' }, async () => {
            const app = build(VERDICT);
            for(let i = 0; i < 5; i++) expect((await request(app).get('/health')).status).to.equal(200);
        });
    });
});
