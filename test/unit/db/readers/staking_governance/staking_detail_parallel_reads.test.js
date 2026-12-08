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
 * Route-level read-plan tests for validator and address staking detail.
 *
 * The query wrapper returns either five or fifty rows from every list leg.
 * Statement counts must remain fixed, while delayed reads prove independent
 * sections overlap without exceeding four active database calls.
 */

'use strict';

const { expect } = require('chai');

const addressReaders = require('../../../../../src/db/readers/staking_governance/address_staking.js');
const validatorReaders = require('../../../../../src/db/readers/staking_governance/validator_detail.js');

const ADDRESS = '1XChainStakingAddressExample';
const PUBKEY = 'a'.repeat(64);

function config(search){
    return { coin: 'BTC', data: { search, sql: { limit: 100 } } };
}

function listRows(rowCount){
    return Array.from({ length: rowCount }, (_, index) => ({
        id: index + 1,
        action_index: index + 1,
        amount: '1.00000000',
        cooldown_end_block: 90
    }));
}

function queryRows(query, rowCount){
    let flat = String(query).replace(/\s+/g, ' ').trim();
    if(flat.includes('SELECT id FROM index_pubkeys')) return [{ id: 7 }];
    if(flat.includes('SELECT id FROM index_addresses')) return [{ id: 9 }];
    if(flat.includes('FROM stakes m LEFT JOIN index_addresses')) return [{
        signing_pubkey: PUBKEY,
        signing_pubkey_id: 7,
        source: ADDRESS,
        stake_action_index: 100,
        version: 1,
        activation_block: 50,
        deactivation_block: null,
        block_index: 40
    }];
    if(flat.includes('as position_count'))
        return [{ position_count: rowCount, active_stake: String(rowCount) }];
    if(flat.includes('SELECT COALESCE(SUM(')) return [{ total: String(rowCount) }];
    if(flat.includes('SELECT MAX(block_index)')) return [{ max_index: 100 }];
    return listRows(rowCount);
}

function utility(){
    return {
        isNull: value => value === null || value === undefined,
        bcformat: value => Number(value || 0).toFixed(8),
        bcsub: (left, right) => String(Number(left || 0) - Number(right || 0))
    };
}

function measuredReader(rowCount){
    let count = 0;
    let active = 0;
    let peak = 0;
    const baseQuery = async (cfg, query) => queryRows(query, rowCount);
    const reader = {
        util: utility(),
        detailLimit: () => 100,
        doQuery: async function (...args){
            count++;
            active++;
            peak = Math.max(peak, active);
            await new Promise(resolve => setImmediate(resolve));
            try { return await baseQuery(...args); }
            finally { active--; }
        },
        getMaxBlockIndex: async function (cfg){
            let rows = await this.doQuery(cfg, 'SELECT MAX(block_index) as max_index FROM blocks', []);
            return Number(rows[0].max_index);
        },
        collectTrail: addressReaders.collectTrail,
        validatorCapabilityRows: function (cfg){
            return this.doQuery(cfg, 'SELECT * FROM validator_capabilities', []);
        },
        getFederationRegistry: async function (cfg){
            await this.doQuery(cfg, 'SELECT * FROM validators', []);
            return null;
        }
    };
    return { reader, metrics: () => ({ count, peak }) };
}

async function measureValidator(rowCount){
    const measured = measuredReader(rowCount);
    const output = await validatorReaders.getValidator.call(measured.reader, config(PUBKEY));
    return { output, ...measured.metrics() };
}

async function measureAddress(rowCount){
    const measured = measuredReader(rowCount);
    const output = await addressReaders.getAddressStaking.call(measured.reader, config(ADDRESS));
    return { output, ...measured.metrics() };
}

function assertBoundedParallelReads(measurement){
    expect(measurement.peak, 'detail reads did not stay within the four-read wave').to.equal(4);
}

describe('validator detail read plan', function (){
    it('keeps 18 statements constant from two to forty rotations and rewards', async function (){
        const two = await measureValidator(2);
        const forty = await measureValidator(40);
        expect(two.count).to.equal(18);
        expect(forty.count).to.equal(two.count);
        expect(two.output[0].rotations).to.have.lengthOf(2);
        expect(two.output[0].rewards).to.have.lengthOf(2);
        expect(forty.output[0].rotations).to.have.lengthOf(40);
        expect(forty.output[0].rewards).to.have.lengthOf(40);
        assertBoundedParallelReads(two);
        assertBoundedParallelReads(forty);
    });
});

describe('address staking detail read plan', function (){
    it('keeps 11 statements constant from five to fifty rows and overlaps at most four', async function (){
        const five = await measureAddress(5);
        const fifty = await measureAddress(50);
        expect(five.count).to.equal(11);
        expect(fifty.count).to.equal(five.count);
        expect(five.output[0].positions).to.have.lengthOf(5);
        expect(fifty.output[0].positions).to.have.lengthOf(50);
        assertBoundedParallelReads(five);
        assertBoundedParallelReads(fifty);
    });
});
