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
 * Price statistics OpenAPI module contract.
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_prices.js');

const RESPONSE_KEYS = [
    'coin', 'batches', 'oracle_available', 'feeds_total', 'publishers', 'updates', 'feeds'
];

function refsIn(value, refs = []){
    if(Array.isArray(value)){
        for(const item of value) refsIn(item, refs);
    } else if(value && typeof value === 'object'){
        if(typeof value.$ref === 'string') refs.push(value.$ref);
        for(const child of Object.values(value)) refsIn(child, refs);
    }
    return refs;
}

describe('price statistics OpenAPI module', function(){
    it('exports the required route tuple', function(){
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/prices');
        expect(ROUTE[1]).to.equal('getPriceStats');
        expect(ROUTE[3]).to.equal('Prices');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/PriceStatsResponse');
        expect(SCHEMAS).to.have.property('PriceStatsResponse');
    });

    it('keeps every component reference inside this module', function(){
        for(const ref of refsIn(SCHEMAS)){
            const prefix = '#/components/schemas/';
            expect(ref.startsWith(prefix), ref).to.equal(true);
            expect(SCHEMAS).to.have.property(ref.slice(prefix.length));
        }
    });

    it('requires the response body and caps nullable feeds at twelve', function(){
        const response = SCHEMAS.PriceStatsResponse;
        expect(response.required).to.deep.equal(RESPONSE_KEYS);
        expect(response.properties.feeds.type).to.deep.equal(['array', 'null']);
        expect(response.properties.feeds.maxItems).to.equal(12);
    });
});
