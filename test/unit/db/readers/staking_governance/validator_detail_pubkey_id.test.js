/*********************************************************************
 *
 * Copyright (c) 2025-2026 Dankest, LLC
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const validatorReaders = require('../../../../../src/db/readers/staking_governance/validator_detail.js');

const PUBKEY = 'a'.repeat(64);
const OTHER  = 'b'.repeat(64);
const LIMIT  = 25;

function config(){
    return { coin: 'BTC', data: { search: PUBKEY, sql: { limit: LIMIT } } };
}

function rotation(id, previous, next){
    return {
        id,
        target_table: 'delegations',
        delegation_action_index: id + 100,
        stake_action_index: id + 200,
        prev_signing_pubkey: previous,
        new_signing_pubkey: next,
        block_index: id + 300,
        timestamp: '2026-01-01T00:00:00.000Z'
    };
}

function legacyRotationOutput(rows){
    return rows
        .filter(row => row.prev_signing_pubkey === PUBKEY || row.new_signing_pubkey === PUBKEY)
        .sort((left, right) => right.id - left.id)
        .slice(0, LIMIT);
}

function makeReader(rotationRows, rewardCount = 0){
    let calls = [];
    let rewards = Array.from({ length: rewardCount }, (_, index) => ({ id: index + 1 }));
    const reader = {
        detailLimit: () => LIMIT,
        util: { bcformat: value => Number(value || 0).toFixed(8) },
        doQuery: async function (cfg, query, args){
            let flat = String(query).replace(/\s+/g, ' ').trim();
            calls.push({ query: flat, args });
            if(flat.includes('SELECT id FROM index_pubkeys')) return [{ id: 7 }];
            if(flat.includes('FROM stakes m LEFT JOIN index_addresses')) return [{
                signing_pubkey: PUBKEY,
                signing_pubkey_id: 7,
                source: '1XChainStakingAddressExample',
                stake_action_index: 900,
                version: 1,
                activation_block: 100,
                deactivation_block: null,
                block_index: 90
            }];
            if(flat.includes('as position_count')) return [{ position_count: 0, active_stake: '0' }];
            if(flat.includes('FROM contract_delegation_rotations m'))
                return legacyRotationOutput(rotationRows);
            if(flat.includes('FROM validator_rewards m')) return rewards;
            return [];
        },
        collectTrail: async () => ({
            rewards_total: '0.00000000',
            collected_total: '0.00000000',
            claimable: '0.00000000',
            collects: []
        }),
        validatorCapabilityRows: async () => [],
        getFederationRegistry: async () => null
    };
    return { reader, calls };
}

async function readRotations(rows){
    const fixture = makeReader(rows);
    const [output] = await validatorReaders.getValidator.call(fixture.reader, config());
    return { output, calls: fixture.calls };
}

describe('validator detail pubkey id reads', function (){
    it('matches the legacy joined-pubkey result when the validator is on either side', async function (){
        for(const rows of [
            [rotation(11, PUBKEY, OTHER), rotation(10, OTHER, OTHER)],
            [rotation(21, OTHER, PUBKEY), rotation(20, OTHER, OTHER)]
        ]){
            const { output } = await readRotations(rows);
            expect(output.rotations).to.deep.equal(legacyRotationOutput(rows));
        }
    });

    it('matches the legacy result on both sides and deduplicates a same-key rotation', async function (){
        const rows = [
            rotation(33, PUBKEY, PUBKEY),
            rotation(32, OTHER, PUBKEY),
            rotation(31, PUBKEY, OTHER)
        ];
        const { output } = await readRotations(rows);
        expect(output.rotations).to.deep.equal(legacyRotationOutput(rows));
        expect(output.rotations.map(row => row.id)).to.deep.equal([33, 32, 31]);
    });

    it('matches the empty legacy result when the validator is on neither side', async function (){
        const rows = [rotation(41, OTHER, OTHER)];
        const { output } = await readRotations(rows);
        expect(output.rotations).to.deep.equal(legacyRotationOutput(rows));
        expect(output.rotations).to.deep.equal([]);
    });

    it('uses two indexable rotation seeks and table-local ids for dependent reads', async function (){
        const { calls } = await readRotations([rotation(51, PUBKEY, OTHER)]);
        const rotationRead = calls.find(call => call.query.includes('FROM contract_delegation_rotations m'));
        expect(rotationRead.query).to.include('WHERE prev_signing_pubkey_id=? UNION SELECT id');
        expect(rotationRead.query).to.include('WHERE new_signing_pubkey_id=?');
        expect(rotationRead.query).to.not.include('UNION ALL');
        expect(rotationRead.query).to.not.match(/WHERE \(pp\.pubkey|np\.pubkey=\?/);
        expect(rotationRead.query).to.match(/ORDER BY m\.id DESC LIMIT 25$/);
        expect(rotationRead.args).to.deep.equal([7, 7]);

        const idTables = [
            'stakes m INNER JOIN blocks',
            'unstakes m',
            'delegations m',
            'stake_key_revocations m',
            'validator_rewards m',
            'capability_slash_events m',
            'slash_events m',
            'full_node_verifications m'
        ];
        for(const table of idTables){
            const read = calls.find(call => call.query.includes('FROM ' + table));
            expect(read, 'missing read for ' + table).to.exist;
            expect(read.query).to.include('m.signing_pubkey_id=?');
            expect(read.args).to.deep.equal([7]);
        }
    });
});
