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
 * Contract checks for the contract execution statistics OpenAPI module.
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_executions.js');

function refsIn(value, refs = []){
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) refsIn(child, refs);
    return refs;
}

describe('contract execution statistics OpenAPI module', () => {
    it('publishes the execution statistics route', () => {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/executions');
        expect(ROUTE[1]).to.equal('getExecutionStats');
        expect(ROUTE[3]).to.equal('Contracts');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/ExecutionStatsResponse');
        expect(SCHEMAS).to.have.property('ExecutionStatsResponse');
    });

    it('keeps every component reference inside this schema module', () => {
        for(const ref of refsIn(SCHEMAS)){
            const prefix = '#/components/schemas/';
            expect(ref.startsWith(prefix), ref).to.equal(true);
            expect(SCHEMAS).to.have.property(ref.slice(prefix.length));
        }
    });

    it('requires the exact response body and caps the methods board', () => {
        const response = SCHEMAS.ExecutionStatsResponse;
        const bodyKeys = [
            'coin', 'tip', 'total', 'recent', 'by_status', 'gas', 'callers',
            'constructor_calls', 'methods', 'counting',
        ];
        expect(response.required).to.deep.equal(bodyKeys);
        expect(Object.keys(response.properties).filter(key => key !== 'runtime')).to.deep.equal(bodyKeys);
        expect(response.required[response.required.length - 1]).to.equal('counting');
        expect(response.properties.methods.maxItems).to.equal(20);
        expect(response.properties.runtime).to.include({ type: 'string' });
    });

    it('marks only counter-backed sections nullable while counting', () => {
        const properties = SCHEMAS.ExecutionStatsResponse.properties;
        for(const name of ['total', 'by_status', 'callers', 'constructor_calls', 'methods']){
            expect(properties[name].type, name).to.include('null');
            expect(properties[name].description).to.equal('null while the indexer is still counting');
        }
        expect(properties.gas.properties.total.type).to.include('null');
        expect(properties.gas.properties.total.pattern).to.equal('^[0-9]+$');
        expect(properties.gas.properties.largest.type).to.include('null');
    });
});
