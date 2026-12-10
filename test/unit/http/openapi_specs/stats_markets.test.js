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
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_markets.js');

const SCHEMA_REF_PREFIX = '#/components/schemas/';
const RESPONSE_KEYS = [
    'coin', 'tip', 'markets_total', 'priced_total', 'active_24h_total',
    'fills_total', 'native_volume_24h', 'top_volume', 'movers', 'priced',
    'newest', 'last_trade', 'counting',
];
const NULLABLE_COUNTED_KEYS = [
    'markets_total', 'priced_total', 'active_24h_total', 'native_volume_24h',
    'top_volume', 'movers', 'priced', 'fills_total',
];

function collectRefs(value, refs = []) {
    if(Array.isArray(value)) {
        for(const item of value) collectRefs(item, refs);
    } else if(value && typeof value === 'object') {
        if(typeof value.$ref === 'string') refs.push(value.$ref);
        for(const child of Object.values(value)) collectRefs(child, refs);
    }
    return refs;
}

describe('stats markets OpenAPI fragment', function () {
    it('declares the markets stats route and response schema', function () {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/markets');
        expect(ROUTE[1]).to.equal('getMarketStats');
        expect(ROUTE[3]).to.equal('Markets');
        expect(ROUTE[5].schema.$ref).to.equal(SCHEMA_REF_PREFIX + 'MarketStatsResponse');
        expect(SCHEMAS).to.have.property('MarketStatsResponse');
    });

    it('keeps every schema reference inside this fragment resolvable', function () {
        const refs = collectRefs(SCHEMAS);
        expect(refs).not.to.be.empty;
        for(const ref of refs) {
            expect(ref).to.match(/^#\/components\/schemas\//);
            expect(SCHEMAS).to.have.property(ref.slice(SCHEMA_REF_PREFIX.length));
        }
    });

    it('requires the complete wire body with counting last', function () {
        expect(SCHEMAS.MarketStatsResponse.required).to.deep.equal(RESPONSE_KEYS);
    });

    it('marks all eight counted sections nullable while counting', function () {
        const properties = SCHEMAS.MarketStatsResponse.properties;
        for(const key of NULLABLE_COUNTED_KEYS) {
            expect(properties[key].type, key).to.include('null');
            expect(properties[key].description, key).to.equal('null while the indexer is still counting');
        }
    });
});
