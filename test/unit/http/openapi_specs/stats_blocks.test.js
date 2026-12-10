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
 *
 * Contract checks for the bounded block statistics OpenAPI module.
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_blocks.js');

function schemaRefs(value, refs = []){
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) schemaRefs(child, refs);
    return refs;
}

describe('block statistics OpenAPI module', function(){
    it('publishes the block statistics route contract', function(){
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/blocks');
        expect(ROUTE[1]).to.equal('getBlockStats');
        expect(ROUTE[3]).to.equal('Core');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/BlockStatsResponse');
        expect(SCHEMAS).to.have.property('BlockStatsResponse');
    });

    it('keeps every component reference inside the exported schema set', function(){
        for(const ref of schemaRefs(SCHEMAS)){
            const match = ref.match(/^#\/components\/schemas\/(.+)$/);
            expect(match, ref).to.not.equal(null);
            expect(SCHEMAS, ref).to.have.property(match[1]);
        }
    });

    it('requires exactly the response body keys and permits a null average', function(){
        const response = SCHEMAS.BlockStatsResponse;
        expect(response.required).to.deep.equal([
            'coin', 'tip', 'window', 'avg_block_seconds'
        ]);
        expect(response.properties.avg_block_seconds.type).to.deep.equal(['number', 'null']);
    });
});
