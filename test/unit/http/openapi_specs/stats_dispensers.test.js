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
 * Contract checks for the dispenser landing OpenAPI fragment.
 */

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_dispensers.js');

function refsInside(value, refs = []){
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) refsInside(child, refs);
    return refs;
}

function atPath(value, path){
    return path.split('.').reduce((node, key) => node.properties[key], value);
}

function acceptsNull(schema){
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    return types.includes('null') || (schema.anyOf || []).some(choice => choice.type === 'null');
}

describe('dispenser stats OpenAPI fragment', function(){
    it('exports the dispenser stats route and response schema', function(){
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/dispensers');
        expect(ROUTE[1]).to.equal('getDispenserStats');
        expect(ROUTE[3]).to.equal('Dispensers');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/DispenserStatsResponse');
        expect(SCHEMAS).to.have.property('DispenserStatsResponse');
    });

    it('keeps every component reference inside this fragment', function(){
        const names = refsInside(SCHEMAS).map(ref => ref.split('/').pop());
        for(const name of names) expect(SCHEMAS, name).to.have.property(name);
    });

    it('requires every body key, with counting last', function(){
        expect(SCHEMAS.DispenserStatsResponse.required).to.deep.equal([
            'coin', 'now', 'dispensers', 'dispenses', 'runway',
            'leaderboard', 'records', 'counting',
        ]);
    });

    it('marks every counter-backed section nullable while counting', function(){
        const response = SCHEMAS.DispenserStatsResponse;
        const paths = [
            'dispensers.total', 'dispensers.by_status',
            'dispenses.total', 'dispenses.valid', 'dispenses.failed', 'dispenses.weekly',
            'runway', 'leaderboard.trending.all', 'leaderboard.new.all',
            'leaderboard.expiring_soon', 'leaderboard.nearly_sold_out',
            'records.biggest_stock', 'records.cheapest_lot', 'records.most_attempted',
            'records.top_buyer',
        ];
        for(const path of paths){
            const schema = atPath(response, path);
            expect(acceptsNull(schema), path + ' accepts null').to.equal(true);
            expect(schema.description, path + ' describes counting')
                .to.include('null while the indexer is still counting');
        }
    });
});
