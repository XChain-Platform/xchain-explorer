'use strict';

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
 ********************************************************************/

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const Utility = require('../../../../src/lib/utility.js');
const { expect, makeExplorer, request } = require('./explorer_routing.test/support/helpers.js');
const { createConfigInfoStub, getFullConfig } = require('../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../fixtures/mock-query-args.js');
const { classifyRequest, CATCH_ALL } = require('../../../../src/http/cache_control.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});
const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../docs/openapi.json'), 'utf8'));
const ROUTES = [
    ['/TBTC/api/stats/activity', 'getActivityStats', 'Network', 'ActivityStatsResponse',
        require('../../../../docs/openapi.stats_activity.js'), [['/TBTC/api/stats/tokens', 'getTokenStats']]],
    ['/TBTC/api/stats/addresses', 'getAddressStats', 'Network', 'AddressStatsResponse',
        require('../../../../docs/openapi.stats_addresses.js'), [['/TBTC/api/addresses', 'getAddresses'], ['/TBTC/api/rich_list/XCHAIN', 'getRichList']]],
    ['/TBTC/api/stats/blocks', 'getBlockStats', 'Core', 'BlockStatsResponse',
        require('../../../../docs/openapi.stats_blocks.js'), [['/TBTC/api/blocks', 'getBlocks']]],
    ['/TBTC/api/stats/contracts', 'getContractStats', 'Contracts', 'ContractStatsResponse',
        require('../../../../docs/openapi.stats_contracts.js'), [['/TBTC/api/contracts', 'getContracts'], ['/TBTC/api/contracts/QAEdge/name', 'getContracts'], ['/TBTC/api/contract/5462', 'getContract']]],
    ['/TBTC/api/stats/dispensers', 'getDispenserStats', 'Dispensers', 'DispenserStatsResponse',
        require('../../../../docs/openapi.stats_dispensers.js'), [['/TBTC/api/dispensers', 'getDispensers'], ['/TBTC/api/dispensers/123/block', 'getDispensers']]],
    ['/TBTC/api/stats/executions', 'getExecutionStats', 'Contracts', 'ExecutionStatsResponse',
        require('../../../../docs/openapi.stats_executions.js'), [['/TBTC/api/executions', 'getExecutions']]],
    ['/TDOGE/api/stats/markets', 'getMarketStats', 'Markets', 'MarketStatsResponse',
        require('../../../../docs/openapi.stats_markets.js'), [['/TDOGE/api/markets', 'getMarkets'], ['/TDOGE/api/markets/VILLAR', 'getMarkets']]],
    ['/TBTC/api/stats/orders', 'getOrderStats', 'Markets', 'OrderStatsResponse',
        require('../../../../docs/openapi.stats_orders.js'), [['/TBTC/api/orders', 'getOrders'], ['/TBTC/api/orders/123/block', 'getOrders'], ['/TBTC/api/order_matches', 'getOrderMatches']]],
    ['/TDOGE/api/stats/prices', 'getPriceStats', 'Prices', 'PriceStatsResponse',
        require('../../../../docs/openapi.stats_prices.js'), [['/TDOGE/api/price_snapshots', 'getPriceSnapshots']]],
    ['/TBTC/api/stats/rewards', 'getRewardStats', 'Staking', 'RewardStats',
        require('../../../../docs/openapi.stats_rewards.js'), [['/TBTC/api/rewards', 'getValidatorRewards']]],
    ['/TBTC/api/stats/staking', 'getStakingSummary', 'Staking', 'StakingSummaryResponse',
        require('../../../../docs/openapi.stats_staking.js'), [['/TBTC/api/validators', 'getValidators']]],
    ['/TDOGE/api/stats/swaps', 'getSwapStats', 'Markets', 'SwapStatsResponse',
        require('../../../../docs/openapi.stats_swaps.js'), [['/TDOGE/api/swaps/5682/block', 'getSwaps'], ['/TDOGE/api/swap_matches', 'getSwapMatches']]],
];

function makeRouteExplorer(){
    const config = getFullConfig();
    config.COIN_AVAILABLE.TBTC = 'BTC (testnet)';
    config.COIN_AVAILABLE.TDOGE = 'DOGE (testnet)';
    return makeExplorer(config);
}

async function resolvedMethod(explorer, requestPath){
    const { cfg } = await request(explorer, requestPath);
    return cfg && cfg.data.method;
}

function rewardConfig(){
    return makeConfig({ coin: 'TBTC', type: 'api', data: { method: 'getRewardStats' } });
}

function makeRewardDb(){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    db.resultCacheGeneration = sinon.stub().resolves(9001);
    db.doQuery = sinon.stub().resolves([]);
    return db;
}

describe('stats routes', function(){
    afterEach(function(){ sinon.restore(); });

    it('resolves every stats path and preserves its neighboring routes', async function(){
        const explorer = makeRouteExplorer();
        for(const [requestPath, method, , , , neighbours] of ROUTES){
            expect(await resolvedMethod(explorer, requestPath), requestPath).to.equal(method);
            for(const [neighbour, neighbourMethod] of neighbours)
                expect(await resolvedMethod(explorer, neighbour), neighbour).to.equal(neighbourMethod);
        }
        expect(await resolvedMethod(explorer, '/TBTC/api/stats/tokens')).to.equal('getTokenStats');
        const missing = await request(explorer, '/TBTC/api/stats/other');
        expect(missing.cfg).to.equal(null);
        expect(missing.res._status).to.equal(404);
    });

    it('classifies every stats route as tip cached', function(){
        for(const [requestPath] of ROUTES)
            expect(classifyRequest('GET', requestPath, CATCH_ALL), requestPath).to.equal('tip');
    });

    it('publishes every fragment route and schema in OpenAPI', function(){
        for(const [requestPath, , tag, schema, fragment] of ROUTES){
            const specPath = requestPath.replace(/^\/(?:TBTC|TDOGE)/, '/{COIN}');
            const operation = SPEC.paths[specPath].get;
            expect(operation.tags, specPath).to.deep.equal([tag]);
            expect(operation.summary, specPath).to.equal(fragment.ROUTE[4]);
            expect(operation.responses['200'].content['application/json'].schema)
                .to.deep.equal({ $ref: '#/components/schemas/' + schema });
            for(const [name, value] of Object.entries(fragment.SCHEMAS))
                expect(SPEC.components.schemas[name], name).to.deep.equal(value);
        }
    });

    it('publishes the root staking fragment summary', function(){
        const fragment = require('../../../../docs/openapi.stats_staking.js');
        const operation = SPEC.paths['/{COIN}/api/stats/staking'].get;
        expect(fragment.ROUTE[4]).to.equal('Validator set and staking totals for one coin');
        expect(operation.summary).to.equal(fragment.ROUTE[4]);
    });

    it('caches identical reward stats reads at one tip', async function(){
        const db = makeRewardDb();
        const first = await db.getData(rewardConfig());
        const statements = db.doQuery.callCount;
        expect(db._rewardStatsCache.size).to.equal(1);
        const second = await db.getData(rewardConfig());
        expect(statements).to.be.greaterThan(0);
        expect(db.doQuery.callCount).to.equal(statements);
        expect(second).to.deep.equal(first);
        expect(db.resultCacheGeneration.callCount).to.equal(2);
    });
});
