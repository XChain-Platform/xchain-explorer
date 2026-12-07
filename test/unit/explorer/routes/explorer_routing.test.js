'use strict';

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
 * Unit tests for URL matching and cfg construction in XChainExplorer.processRequest()
 *
 * Strategy: proxyquire replaces express and db/index.js so the class can be instantiated
 * without a real database or HTTP server.  A MockDB captures the cfg object passed
 * to getData(), letting each test inspect what processRequest() built from the URL.
 */

const { expect, mockReq, makeExplorer, request, state } = require('./explorer_routing.test/support/helpers.js');
const { newRequestState } = require('../../../../src/explorer/request/state.js');
const { resolveRoute } = require('../../../../src/explorer/request/resolve_route.js');

const BTC_ADDRESS = '1JDogZS6tQcSxwfxhv6XKKjcyicYA4Feev';

function templatePath(template, info){
    const declaredType = Array.isArray(info) ? info[1] : null;
    const type = Array.isArray(declaredType) ? declaredType[0]
        : (typeof declaredType === 'string' ? declaredType : 'address');
    return template
        .replace('{COIN}', 'BTC')
        .replace('{QUERY}', '1')
        .replace('{TYPE}', type)
        .replace('{TICK1}', 'XCHAIN')
        .replace('{TICK2}', 'BTC')
        .replace('{ADDRESS}', BTC_ADDRESS);
}

async function resolveOnly(explorer, path){
    const req = mockReq(path);
    const config = await explorer.configInfo.getConfig();
    const routeState = newRequestState(explorer, req, config);
    await resolveRoute(explorer, req, routeState);
    return routeState.cfg;
}

function registerBareListRoutes(){
describe('bare list-all api routes', function () {
    for (const [name, method] of [['tokens', 'getTokens'], ['orders', 'getOrders'], ['swaps', 'getSwaps'], ['dispensers', 'getDispensers']]) {
        it('/BTC/api/' + name + ' resolves to ' + method + ' with no search term', async function () {
            const { cfg } = await request(state.explorer, '/BTC/api/' + name);
            expect(cfg).to.not.be.null;
            expect(cfg.type).to.equal('api');
            expect(cfg.data.method).to.equal(method);
            expect(cfg.data.search).to.equal(undefined);
        });

        it('/BTC/api/' + name + '/1/block still resolves to ' + method + ' with its filter', async function () {
            const { cfg } = await request(state.explorer, '/BTC/api/' + name + '/1/block');
            expect(cfg.data.method).to.equal(method);
            expect(cfg.data.search).to.equal('1');
            expect(cfg.data.type).to.equal('block');
        });
    }
});
}

function registerListFilterRoutes(){
describe('list filter route parity', function () {
    const cases = [
        ['api', 'links', 'XCHAIN', 'token', 'getLinks'],
        ['api', 'order_matches', BTC_ADDRESS, 'address', 'getOrderMatches'],
        ['api', 'order_matches', 'XCHAIN', 'token', 'getOrderMatches'],
        ['explorer', 'order_matches', BTC_ADDRESS, 'address', 'getOrderMatches'],
        ['explorer', 'order_matches', 'XCHAIN', 'token', 'getOrderMatches'],
        ['api', 'swap_matches', BTC_ADDRESS, 'address', 'getSwapMatches'],
        ['api', 'swap_matches', 'XCHAIN', 'token', 'getSwapMatches'],
        ['explorer', 'swap_matches', BTC_ADDRESS, 'address', 'getSwapMatches'],
        ['explorer', 'swap_matches', 'XCHAIN', 'token', 'getSwapMatches'],
        ['api', 'validators', '100', 'block', 'getValidators'],
        ['api', 'validators', BTC_ADDRESS, 'address', 'getValidators']
    ];

    for (const [surface, resource, search, type, method] of cases) {
        it(`/${surface}/${resource}/{QUERY}/${type} resolves to ${method}`, async function () {
            const path = `/BTC/${surface}/${resource}/${search}/${type}`;
            const { cfg } = await request(state.explorer, path);
            expect(cfg, path).to.not.equal(null);
            expect(cfg.type).to.equal(surface);
            expect(cfg.data.method).to.equal(method);
            expect(cfg.data.search).to.equal(search);
            expect(cfg.data.type).to.equal(type);
        });
    }
});
}

function registerTabCountRoutes(){
describe('tab count routes', function () {
    it('routes an address to the address count reader', async function () {
        const { cfg } = await request(state.explorer, `/BTC/api/counts/address/${BTC_ADDRESS}`);
        expect(cfg.data.method).to.equal('getAddressCounts');
        expect(cfg.data.search).to.equal(BTC_ADDRESS);
        expect(cfg.data.type).to.equal('address');
    });

    it('routes a ticker to the token count reader', async function () {
        const { cfg } = await request(state.explorer, '/BTC/api/counts/token/XCHAIN');
        expect(cfg.data.method).to.equal('getTokenCounts');
        expect(cfg.data.search).to.equal('XCHAIN');
        expect(cfg.data.type).to.equal('token');
    });
});
}

function registerCompleteRouteParity(){
describe('complete route-table parity', function () {
    it('resolves every declared template to its own handler', async function () {
        const countRoutes = new Set([
            '/{COIN}/api/counts/address/{QUERY}',
            '/{COIN}/api/counts/token/{QUERY}'
        ]);

        for(const surface of ['html', 'api', 'explorer']){
            for(const [template, info] of Object.entries(state.explorer.urls[surface])){
                const path = templatePath(template, info);
                const cfg = await resolveOnly(state.explorer, path);
                expect(cfg.type, template).to.equal(surface);
                if(surface === 'html'){
                    expect(cfg.file, template).to.equal(info);
                } else {
                    expect(cfg.data.method, template).to.equal(info[0]);
                    if(template.includes('{QUERY}'))
                        expect(cfg.data.search, template).to.equal('1');
                }
                if(template.includes('/api/counts/'))
                    expect(countRoutes.has(template), template).to.equal(true);
            }
        }
    });

    it('leaves representative non-routes unmatched', async function () {
        const paths = [
            '/xyz', '/foo.html', '/BTC/no_such_page',
            '/BTC/api/no_such_resource', '/BTC/explorer/no_such_resource'
        ];
        for(const path of paths){
            const cfg = await resolveOnly(state.explorer, path);
            expect(cfg.file, path).to.equal(null);
            expect(cfg.data.method, path).to.equal(null);
        }
    });
});
}

describe('XChainExplorer.processRequest – routing', function () {

    before(function () {
        state.explorer = makeExplorer();
    });

    require('./explorer_routing.test/support/parsing.js');
    require('./explorer_routing.test/support/responses.js');
    require('./explorer_routing.test/support/freshness.js');
    require('./explorer_routing.test/support/remaining.js');

    registerBareListRoutes();
    registerListFilterRoutes();
    registerTabCountRoutes();
    registerCompleteRouteParity();
});
