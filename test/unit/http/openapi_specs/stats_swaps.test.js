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
 **********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_swaps.js');

function schemaRefs(value, refs = []) {
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) schemaRefs(child, refs);
    return refs;
}

describe('swap stats OpenAPI fragment', function () {
    it('publishes the swap stats route contract', function () {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/swaps');
        expect(ROUTE[1]).to.equal('getSwapStats');
        expect(ROUTE[3]).to.equal('Markets');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/SwapStatsResponse');
        expect(SCHEMAS).to.have.property('SwapStatsResponse');
    });

    it('keeps every component reference inside this fragment', function () {
        for(const ref of schemaRefs(SCHEMAS)) {
            expect(ref).to.match(/^#\/components\/schemas\//);
            expect(SCHEMAS).to.have.property(ref.split('/').pop());
        }
    });

    it('requires the complete response body with counting last', function () {
        expect(SCHEMAS.SwapStatsResponse.required).to.deep.equal([
            'coin', 'now', 'swaps', 'next_expiry', 'matches', 'top_pairs', 'counting',
        ]);
        expect(SCHEMAS.SwapStatsResponse.properties.top_pairs.maxItems).to.equal(5);
    });
});
