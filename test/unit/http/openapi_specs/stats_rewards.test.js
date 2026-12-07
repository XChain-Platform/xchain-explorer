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
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_rewards.js');

function componentRefs(value, refs = []){
    if(!value || typeof value !== 'object') return refs;
    if(typeof value.$ref === 'string') refs.push(value.$ref);
    for(const child of Object.values(value)) componentRefs(child, refs);
    return refs;
}

describe('validator reward stats OpenAPI module', function(){
    it('publishes the reward stats route and response component', function(){
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/rewards');
        expect(ROUTE[1]).to.equal('getRewardStats');
        expect(ROUTE[3]).to.equal('Staking');
        expect(ROUTE[5].schema.$ref).to.equal('#/components/schemas/RewardStats');
        expect(SCHEMAS).to.have.property('RewardStats');
    });

    it('keeps every component reference inside this module resolvable', function(){
        const prefix = '#/components/schemas/';
        for(const ref of componentRefs(SCHEMAS)){
            expect(ref).to.match(/^#\/components\/schemas\//);
            expect(SCHEMAS).to.have.property(ref.slice(prefix.length));
        }
    });

    it('requires the response fields and marks counting-backed sections nullable', function(){
        const rewardStats = SCHEMAS.RewardStats;
        expect(rewardStats.required).to.deep.equal([
            'rewards', 'rewards_24h', 'rewards_7d', 'days',
            'by_type', 'daily', 'counting'
        ]);
        expect(rewardStats.properties.rewards.nullable).to.equal(true);
        expect(rewardStats.properties.by_type.nullable).to.equal(true);
        expect(rewardStats.properties.daily.nullable).to.equal(true);
    });
});
