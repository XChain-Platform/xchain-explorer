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
const { ROUTE, SCHEMAS } = require('../../../../docs/openapi.stats_staking.js');

function refsIn(node, refs = []){
    if(!node || typeof node !== 'object') return refs;
    if(typeof node.$ref === 'string') refs.push(node.$ref);
    for(const value of Object.values(node)) refsIn(value, refs);
    return refs;
}

function allowsNull(schema){
    if(Array.isArray(schema.type) && schema.type.includes('null')) return true;
    return Array.isArray(schema.oneOf) && schema.oneOf.some(item => item.type === 'null');
}

describe('staking summary OpenAPI fragment', function () {
    it('exports the staking summary route in the route-table shape', function () {
        expect(ROUTE[0]).to.equal('/{COIN}/api/stats/staking');
        expect(ROUTE[1]).to.equal('getStakingSummary');
        expect(ROUTE[3]).to.equal('Staking');
        expect(ROUTE[5].schema.$ref)
            .to.equal('#/components/schemas/StakingSummaryResponse');
        expect(SCHEMAS).to.have.property('StakingSummaryResponse');
    });

    it('keeps every component reference inside this fragment', function () {
        const names = refsIn(SCHEMAS).map(ref => ref.replace('#/components/schemas/', ''));
        expect(names).not.to.be.empty;
        for(const name of names) expect(SCHEMAS).to.have.property(name);
    });

    it('requires the nullable sections and leaves counting last', function () {
        const response = SCHEMAS.StakingSummaryResponse;
        const sections = [
            'stake_rows', 'valid', 'attestations', 'unstakes', 'series',
            'hub_status', 'capabilities'
        ];
        expect(response.required).to.include.members(sections);
        for(const section of sections) {
            expect(allowsNull(response.properties[section]), section + ' nullable').to.equal(true);
        }
        expect(response.properties.stake_rows.description)
            .to.include('null while the indexer is still counting');
        expect(response.properties.valid.description)
            .to.include('null while the indexer is still counting');
        expect(response.properties.attestations.description)
            .to.include('null while the indexer is still counting');
        expect(response.properties.unstakes.description)
            .to.include('null while the indexer is still counting');
        expect(response.properties.unstakes.description)
            .to.include('capability UNSTAKE rows by outcome: completed, still cooling down, invalid, other');
        expect(response.properties.series.description)
            .to.include('null while the indexer is still counting');
        expect(response.properties.series.description)
            .to.include('stake and unstake rows of any status per UTC month');
        expect(response.properties.hub_status.description.toLowerCase())
            .to.equal('valid stake rows by the hub status of their signing key');
        expect(response.properties.capabilities.description.toLowerCase())
            .to.equal("the hub's capability rows, one per key and capability");
        expect(response.required.at(-1)).to.equal('counting');
        expect(response.properties.counting.type).to.equal('array');
    });

    it('types amounts as decimal strings and attestation quality at four decimals', function () {
        const valid = SCHEMAS.StakingValid.properties;
        const attestations = SCHEMAS.StakingAttestations.properties;
        expect(valid.active_stake.type).to.equal('string');
        expect(valid.valid_stake.type).to.equal('string');
        expect(SCHEMAS.StakingWindow.properties.amount.type).to.equal('string');
        expect(attestations.quality_min.type).to.include('string');
        expect(attestations.quality_min.pattern).to.equal('^-?[0-9]+\\.[0-9]{4}$');
    });
});

describe('staking summary OpenAPI fragment', function () {
    it('types unstake outcomes and exactly twelve monthly buckets', function () {
        const unstakes = SCHEMAS.StakingUnstakes.properties;
        const months = SCHEMAS.StakingSeries.properties.months;
        expect(unstakes.rows.type).to.equal('integer');
        expect(unstakes.completed_amount.type).to.equal('string');
        expect(unstakes.next_release_block.type).to.include('null');
        expect(unstakes.latest_release_block.type).to.include('null');
        expect(months.minItems).to.equal(12);
        expect(months.maxItems).to.equal(12);
        expect(months.items.properties.stakes.type).to.equal('integer');
        expect(months.items.properties.unstakes.type).to.equal('integer');
    });
});
