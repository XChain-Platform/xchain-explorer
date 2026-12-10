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
const { expect, makeExplorer, request } = require('./explorer_routing.test/support/helpers.js');
const { getFullConfig } = require('../../../fixtures/mock-config.js');
const { classifyRequest, CATCH_ALL } = require('../../../../src/http/cache_control.js');

const BODY_KEYS = [
    'coin', 'tip', 'window', 'tokens_total', 'top_by_holders', 'newest',
    'top_by_activity', 'top_by_dispenses', 'top_by_supply', 'counting'
];
const RICH_LIST_SUMMARY = 'One token’s holder ranking and supply stats: circulating supply, holder count, the summed balances alongside it, and the top holders (capped at the request limit, 100 max) with each holder’s percent of circulating supply. Zero balances are excluded. There is no cross-token ranking route';

describe('token stats route', function(){
    let explorer;

    before(function(){
        const config = getFullConfig();
        config.COIN_AVAILABLE.TBTC = 'BTC (testnet)';
        explorer = makeExplorer(config);
    });

    it('resolves the token stats path without claiming another stats name', async function(){
        const found = await request(explorer, '/TBTC/api/stats/tokens');
        expect(found.cfg).to.not.equal(null);
        expect(found.cfg.data.method).to.equal('getTokenStats');

        const missing = await request(explorer, '/TBTC/api/stats/other');
        expect(missing.cfg).to.equal(null);
        expect(missing.res._status).to.equal(404);
    });

    it('preserves representative existing route shapes', async function(){
        const cases = [
            ['/TBTC/api/rich_list/XCHAIN', 'getRichList'],
            ['/TBTC/api/holders/XCHAIN', 'getHolders'],
            ['/TBTC/api/network', 'getNetwork'],
            ['/TBTC/api/contract/1/state', 'getContractState'],
        ];
        for(const [url, method] of cases){
            const { cfg } = await request(explorer, url);
            expect(cfg, url).to.not.equal(null);
            expect(cfg.data.method, url).to.equal(method);
        }
    });

    it('uses the tip cache class', function(){
        expect(classifyRequest('GET', '/TBTC/api/stats/tokens', CATCH_ALL)).to.equal('tip');
    });

    it('publishes the typed OpenAPI response contract', function(){
        const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../docs/openapi.json'), 'utf8'));
        const operation = spec.paths['/{COIN}/api/stats/tokens'].get;
        expect(operation.tags).to.deep.equal(['Tokens']);
        expect(operation.responses['200'].content['application/json'].schema)
            .to.deep.equal({ $ref: '#/components/schemas/TokenStatsResponse' });
        expect(spec.components.schemas.TokenStatsResponse.required).to.deep.equal(BODY_KEYS);
        expect(spec.paths['/{COIN}/api/rich_list/{QUERY}'].get.summary).to.equal(RICH_LIST_SUMMARY);
    });
});
