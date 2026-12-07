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
 **********************************************************************/

'use strict';

const { expect } = require('chai');
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_activity.js');

function refsIn(value, refs = []){
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) refsIn(child, refs);
    return refs;
}

describe('activity stats OpenAPI module', function(){
    it('publishes the activity reader on the Network route', function(){
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/activity');
        expect(ROUTE[1]).to.equal('getActivityStats');
        expect(ROUTE[3]).to.equal('Network');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/ActivityStatsResponse');
        expect(SCHEMAS).to.have.property('ActivityStatsResponse');
    });

    it('keeps every component reference inside the module', function(){
        const names = refsIn(SCHEMAS).map(ref => ref.replace('#/components/schemas/', ''));
        for(const name of names) expect(SCHEMAS, name).to.have.property(name);
    });

    it('requires the response body keys and makes sender counts nullable', function(){
        const response = SCHEMAS.ActivityStatsResponse;
        expect(response.required).to.deep.equal([
            'coin', 'tip', 'window', 'recent', 'by_type', 'days', 'counting'
        ]);
        expect(response.required.at(-1)).to.equal('counting');
        for(const period of ['h24', 'd7', 'd30']){
            const senders = response.properties.recent.properties[period].properties.senders;
            expect(senders.type).to.deep.equal(['integer', 'null']);
            expect(senders.description).to.include('null while the indexer is still counting');
        }
    });
});
