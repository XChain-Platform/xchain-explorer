/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 * List route query-count and scheduling tests.
 */

'use strict';

const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility    = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig }           = require('../../../../fixtures/mock-query-args.js');
const { countTotal }           = require('../../../../../src/db/query_sql/data_totals.js');
const lanes                    = require('../../../../../src/db/query_sql/where_source_lanes.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const COUNT_SQL = 'SELECT count(*) as total FROM sample_rows m WHERE m.id IS NOT NULL';
const TIP_METHODS = [
    'getAttestations', 'getAttestValidatorStats', 'getBalances', 'getCredits',
    'getDebits', 'getDeposits', 'getEmissions', 'getEscrows', 'getExecutions',
    'getFullNodeVerifications', 'getHolders', 'getPolls', 'getStakes',
    'getValidators', 'getWithdrawals'
];
const MIRROR_METHODS = [
    'getAnchorRewardAttestations', 'getCapabilitySnapshots', 'getConfigs',
    'getConsensusState', 'getControllers', 'getCrossChainMatches',
    'getCrossChainSettlements', 'getGovernanceProposals', 'getGovernanceVotes',
    'getOraclePrices', 'getPeers', 'getPriceSnapshots', 'getReorgs',
    'getSlashProposals', 'getTelemetryPings', 'getValidatorCapabilities'
];

function config(method, type = null, search = null){
    return makeConfig({ coin: 'BTC', type: 'api', data: { method, type, search } });
}

function makeRouteDb(rowCount){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const state = { active: 0, maxActive: 0, statements: 0 };
    db.getCanonicalTick = async (cfg, value) => value;
    db.resultCacheGeneration = async () => 'tip-100';
    db.doQuery = async (cfg, sql) => {
        if(String(sql).includes('FROM index_addresses WHERE address=?'))
            return [{ id: 7 }];
        if(/count\(/i.test(sql))
            return [{ total: rowCount }];
        return Array.from({ length: rowCount }, (_, i) => ({ action_index: i + 1 }));
    };
    const query = db.doQuery.bind(db);
    db.doQuery = async (...args) => {
        state.statements++;
        state.active++;
        state.maxActive = Math.max(state.maxActive, state.active);
        await new Promise((resolve) => setImmediate(resolve));
        try { return await query(...args); }
        finally { state.active--; }
    };
    return { db, state };
}

async function runPollsRoute(rowCount){
    const { db, state } = makeRouteDb(rowCount);
    const result = await db.getData(config('getPolls', 'address', 'ADDR'));
    return { result, state };
}

function markedSourceConfig(address, coin = 'BTC'){
    const cfg = config('getIssues', 'address', address);
    cfg.coin = coin;
    lanes.markActionSource(cfg, lanes.ACTION_SOURCE_SQL);
    return cfg;
}

describe('list route query cost', function(){
    it('keeps statement count flat and overlaps independent reads at 5 and 50 rows', async function(){
        const five = await runPollsRoute(5);
        const fifty = await runPollsRoute(50);
        expect(five.result[0]).to.have.length(5);
        expect(fifty.result[0]).to.have.length(50);
        expect(five.result[1]).to.equal(5);
        expect(fifty.result[1]).to.equal(50);
        expect(five.state.statements).to.equal(fifty.state.statements);
        expect(five.state.statements).to.equal(2);
        expect(five.state.maxActive).to.equal(2);
        expect(fifty.state.maxActive).to.equal(2);
    });
});

describe('expanded list totals cache', function(){
    it('counts each newly covered filter once at one tip', async function(){
        const db = {
            configInfo: { env: {} },
            _reorgGen: {},
            resultCacheGeneration: async () => 'tip-100',
            doQuery: async () => { db.counts++; return [{ total: 9 }]; },
            counts: 0
        };
        const methods = [...TIP_METHODS, ...MIRROR_METHODS];
        for(const method of methods){
            await countTotal(db, config(method), COUNT_SQL, []);
            await countTotal(db, config(method), COUNT_SQL, []);
        }
        expect(db.counts).to.equal(methods.length);
    });
});

describe('address id lookup cache', function(){
    it('reuses an assigned id, retries a miss, and refreshes after a reorg', async function(){
        const configInfo = createConfigInfoStub();
        const db = new Database({ configInfo, util: new Utility(configInfo) });
        let lookups = 0;
        let knownId = '7';
        db.doQuery = async (cfg, sql, args) => {
            lookups++;
            return args[0] === 'KNOWN' ? [{ id: knownId }] : [];
        };
        const initial = markedSourceConfig('KNOWN');
        await lanes.resolveActionSource(db, initial);
        await lanes.resolveActionSource(db, markedSourceConfig('KNOWN'));
        expect(initial.data.sql.where.dataArgs).to.deep.equal([7, 7]);
        expect(lookups).to.equal(1);
        await lanes.resolveActionSource(db, markedSourceConfig('UNKNOWN'));
        await lanes.resolveActionSource(db, markedSourceConfig('UNKNOWN'));
        expect(lookups).to.equal(3);
        await lanes.resolveActionSource(db, markedSourceConfig('KNOWN', 'LTC'));
        expect(lookups).to.equal(4);
        db.bumpReorgGeneration('BTC');
        knownId = '11';
        const refreshed = markedSourceConfig('KNOWN');
        await lanes.resolveActionSource(db, refreshed);
        expect(refreshed.data.sql.where.dataArgs).to.deep.equal([11, 11]);
        expect(lookups).to.equal(5);
    });
});
