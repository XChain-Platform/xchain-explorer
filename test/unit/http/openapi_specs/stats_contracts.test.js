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
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_contracts');

const RESPONSE_REQUIRED = ['coin', 'tip', 'window', 'contracts_total', 'valid_total', 'by_status',
    'deployers', 'code_hashes', 'deploys', 'features', 'newest', 'most_used', 'recent_calls',
    'templates', 'counting'];

function collectRefs(value, refs = []) {
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) collectRefs(child, refs);
    return refs;
}

describe('contracts stats OpenAPI fragment', function () {
    it('publishes the contracts stats route and response component', function () {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/contracts');
        expect(ROUTE[1]).to.equal('getContractStats');
        expect(ROUTE[3]).to.equal('Contracts');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/ContractStatsResponse');
        expect(SCHEMAS).to.have.property('ContractStatsResponse');
        expect(ROUTE[4]).to.include('constructor run excluded');
    });

    it('keeps every local component reference resolvable', function () {
        for(const ref of collectRefs(SCHEMAS)) {
            expect(ref).to.match(/^#\/components\/schemas\//);
            expect(SCHEMAS).to.have.property(ref.slice('#/components/schemas/'.length));
        }
    });

    it('requires exactly the fields in the contracts stats response body', function () {
        expect(SCHEMAS.ContractStatsResponse.required).to.deep.equal(RESPONSE_REQUIRED);
    });
});
