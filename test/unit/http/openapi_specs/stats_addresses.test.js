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
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_addresses');

function schemaRefs(node, refs = []) {
    if(!node || typeof node !== 'object') return refs;
    if(typeof node.$ref === 'string') refs.push(node.$ref);
    for(const value of Object.values(node)) schemaRefs(value, refs);
    return refs;
}

describe('address stats OpenAPI fragment', function () {
    it('publishes the address stats route contract', function () {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/addresses');
        expect(ROUTE[1]).to.equal('getAddressStats');
        expect(ROUTE[3]).to.equal('Network');
        expect(ROUTE[4]).to.include('sent at least one action');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/AddressStatsResponse');
        expect(SCHEMAS).to.have.property('AddressStatsResponse');
    });

    it('keeps every component reference inside the fragment', function () {
        for(const ref of schemaRefs(SCHEMAS)) {
            const name = ref.replace('#/components/schemas/', '');
            expect(ref).to.equal('#/components/schemas/' + name);
            expect(SCHEMAS, ref).to.have.property(name);
        }
    });

    it('requires the complete response body with counting last', function () {
        expect(SCHEMAS.AddressStatsResponse.required).to.deep.equal([
            'coin',
            'tip',
            'used_total',
            'registered_total',
            'first_action_time',
            'last_action_time',
            'active',
            'newest',
            'counting',
        ]);
    });

    it('models partial counting and the bounded newest sender list', function () {
        const properties = SCHEMAS.AddressStatsResponse.properties;
        const countingDescription = 'null while the indexer is still counting';

        expect(Object.keys(properties)).to.deep.equal([
            'coin', 'tip', 'used_total', 'registered_total', 'first_action_time',
            'last_action_time', 'active', 'newest', 'runtime', 'counting',
        ]);
        for(const name of ['used_total', 'registered_total', 'first_action_time', 'active', 'newest']) {
            expect(properties[name].type).to.include('null');
            expect(properties[name].description).to.equal(countingDescription);
        }
        expect(properties.active.required).to.deep.equal(['h24', 'd7', 'd30', 'd90']);
        expect(properties.newest.maxItems).to.equal(6);
        expect(properties.counting.items.type).to.equal('string');
        expect(SCHEMAS.AddressStatsNewest.required).to.deep.equal([
            'rank', 'address', 'first_action', 'first_block', 'first_time', 'actions',
        ]);
        expect(SCHEMAS.AddressStatsNewest.properties.first_action.type).to.include('null');
        expect(SCHEMAS.AddressStatsNewest.properties.first_time.type).to.include('null');
    });
});
