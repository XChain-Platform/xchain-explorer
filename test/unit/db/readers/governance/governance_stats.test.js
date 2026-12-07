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
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

let readiness = { ready: { governance: true }, counting: [] };
let blockTimeIndex = true;
const governanceStatsMethods = proxyquire('../../../../../src/db/readers/polls_bets/governance_stats.js', {
    '../../schema_probe.js': { indexPresent: async () => blockTimeIndex },
    '../../stats_read_model.js': { statsReadiness: async () => readiness }
});

const POLL = {
    poll_index: '5794', block_index: '68025857', timestamp: '1793141287',
    source: 'nYQwJv6gWQpSQcW6WsB7Y9RZ6mF5dGjSxP', tick: 'MGRTEST', tick_id: '27',
    question: 'Approve the MGRTEST proposal?', options: '["YES","NO"]',
    poll_status: 'finalized', winning_option: '0', fail_reason: null, decided_early: '0',
    weight_mode: 'balance', tally_mode: 'plurality', total_weight: '199',
    total_voters: '3', min_voters: '1', min_voters_met: '1', quorum: '0.1',
    quorum_met: '1', end_block: '68025862', effective_close_block: null,
    resolved_block: '68025863', finalized_action_index: '5800', resolved_time: '1793141347'
};

const RESULTS = [
    { option_index: '0', total_weight: '198', voter_count: '1' },
    { option_index: '1', total_weight: '1', voter_count: '2' }
];

const BALLOTS = [
    { action_index: '5798', choice: '0', block_index: '68025861', timestamp: '1793141327',
        address: 'nBallotOne', replaced: '1' },
    { action_index: '5797', choice: '1', block_index: '68025860', timestamp: '1793141317',
        address: 'nBallotTwo', replaced: '0' },
    { action_index: '5795', choice: '1', block_index: '68025858', timestamp: '1793141297',
        address: 'nBallotOne', replaced: '0' }
];

const DELEGATIONS = [{
    action_index: '5796', block_index: '68025859', timestamp: '1793141307',
    address: 'nW2GuRYehquq4pZR1f8RbBtE2G5fGJUjgj',
    delegate: 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4'
}];

const COUNTS = [
    { scope: 'gov', bucket: 'polls_finalized', value: '2', last_index: '5800' },
    { scope: 'gov', bucket: 'ballots', value: '3', last_index: '5798' },
    { scope: 'gov_delegations', bucket: '27', value: '1', last_index: '5796' }
];

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function config(){
    return makeConfig({ coin: 'TDOGE', type: 'api', data: { method: 'getGovernanceStats' } });
}

function fixture(overrides = {}){
    return {
        poll: [POLL], counts: COUNTS, last7d: [{ last_7d: '3' }],
        results: RESULTS, ballots: BALLOTS, delegations: DELEGATIONS,
        ...overrides
    };
}

function makeDb(data = fixture()){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    Object.defineProperty(db, 'getGovernanceStats',
        Object.getOwnPropertyDescriptor(governanceStatsMethods, 'getGovernanceStats'));
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => {
        const sql = flat(query);
        if(sql.includes('FROM polls m')) return data.poll;
        if(sql.includes('FROM stats_counts')) return data.counts;
        if(sql.includes('COUNT(DISTINCT v.action_index)')) return data.last7d;
        if(sql.includes('FROM poll_results m')) return data.results;
        if(sql.includes('FROM votes m')) return data.ballots;
        if(sql.includes('FROM vote_delegations m')) return data.delegations;
        throw new Error('unexpected statement: ' + sql);
    });
    return db;
}

function calls(db){
    return db.doQuery.getCalls().map(call => ({
        sql: flat(call.args[1]), args: call.args[2] || []
    }));
}

function timelineEvent(kind, action, block, time, address, extras = {}){
    return {
        kind, action_index: action, block_index: block, timestamp: time, address,
        delegate: null, choices: [], replaced: false, ...extras
    };
}

function expectedTimeline(){
    return [
        timelineEvent('opened', 5794, 68025857, 1793141287, POLL.source),
        timelineEvent('ballot', 5795, 68025858, 1793141297, 'nBallotOne', { choices: [1] }),
        timelineEvent('delegation', 5796, 68025859, 1793141307,
            'nW2GuRYehquq4pZR1f8RbBtE2G5fGJUjgj', { delegate: 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4' }),
        timelineEvent('ballot', 5797, 68025860, 1793141317, 'nBallotTwo', { choices: [1] }),
        timelineEvent('ballot', 5798, 68025861, 1793141327, 'nBallotOne',
            { choices: [0], replaced: true }),
        timelineEvent('finalized', 5800, 68025863, 1793141347, null)
    ];
}

function expectedBody(){
    return {
        coin: 'TDOGE', counts_ready: true,
        polls: { total: 2, open: 0, finalized: 2, failed_quorum: 0, refused: 0 },
        ballots: { total: 3, last_7d: 3 },
        latest: {
            poll_index: 5794, tick: 'MGRTEST', question: 'Approve the MGRTEST proposal?',
            source: POLL.source, options: ['YES', 'NO'], poll_status: 'finalized',
            winning_option: 0, fail_reason: null, decided_early: false,
            weight_mode: 'balance', tally_mode: 'plurality', total_weight: '199',
            total_voters: 3, min_voters: 1, min_voters_met: true, quorum: '0.1',
            quorum_met: true, block_index: 68025857, timestamp: 1793141287,
            end_block: 68025862, close_block: 68025862, resolved_block: 68025863,
            resolved_time: 1793141347, delegations_active: 1,
            results: [
                { option_index: 0, total_weight: '198', voter_count: 1 },
                { option_index: 1, total_weight: '1', voter_count: 2 }
            ],
            timeline: expectedTimeline(), timeline_truncated: false
        },
        counting: []
    };
}

beforeEach(function(){
    readiness = { ready: { governance: true }, counting: [] };
    blockTimeIndex = true;
});

describe('getGovernanceStats live TDOGE response', function(){
    it('builds the exact counters, poll result and six-event timeline', async function(){
        const db = makeDb();
        const response = await db.getGovernanceStats(config());
        expect(response).to.deep.equal([expectedBody()]);
        expect(calls(db)).to.have.length(6);
        expect(calls(db)[1].args).to.deep.equal(['gov', 'gov_delegations', '27']);
        expect(Object.getOwnPropertyNames(governanceStatsMethods).filter(name => name !== 'constructor'))
            .to.deep.equal(['getGovernanceStats']);
    });
});

describe('getGovernanceStats bounded statement plan', function(){
    it('keeps six statements for three and 600 canned ballot rows', async function(){
        const small = makeDb();
        const manyRows = Array.from({ length: 600 }, (value, index) => ({
            action_index: String(7000 - index), choice: String(index % 2),
            block_index: String(68026000 - index), timestamp: String(1793150000 - index),
            address: 'nVoter' + index, replaced: '0'
        }));
        const large = makeDb(fixture({ ballots: manyRows }));
        const [smallBody] = await small.getGovernanceStats(config());
        const [largeBody] = await large.getGovernanceStats(config());
        expect(calls(small)).to.have.length(6);
        expect(calls(large)).to.have.length(6);
        expect(calls(small).map(call => call.sql)).to.deep.equal(calls(large).map(call => call.sql));
        expect(smallBody.latest.timeline_truncated).to.equal(false);
        expect(largeBody.latest.timeline_truncated).to.equal(true);
        expect(largeBody.latest.timeline).to.have.length(12);
    });

    it('runs only the poll, counters and seven-day statements without a closed poll', async function(){
        const db = makeDb(fixture({ poll: [] }));
        const [body] = await db.getGovernanceStats(config());
        expect(calls(db)).to.have.length(3);
        expect(body.latest).to.equal(null);
        expect(body.counts_ready).to.equal(true);
        expect(body.counting).to.deep.equal([]);
        expect(calls(db).some(call => call.sql.includes('poll_results'))).to.equal(false);
    });
});

describe('getGovernanceStats readiness and schema gates', function(){
    it('nulls counters and skips S2 while governance counting is incomplete', async function(){
        readiness = { ready: { governance: false }, counting: ['governance'] };
        const db = makeDb();
        const [body] = await db.getGovernanceStats(config());
        expect(body.counts_ready).to.equal(false);
        expect(body.polls).to.equal(null);
        expect(body.ballots.total).to.equal(null);
        expect(body.latest.delegations_active).to.equal(null);
        expect(body.counting).to.deep.equal(['governance']);
        expect(calls(db)).to.have.length(5);
        expect(calls(db).some(call => call.sql.includes('stats_counts'))).to.equal(false);
    });

    it('skips S3 and returns null last_7d without the required blocks index', async function(){
        blockTimeIndex = false;
        const db = makeDb();
        const [body] = await db.getGovernanceStats(config());
        expect(calls(db)).to.have.length(5);
        expect(body.ballots.last_7d).to.equal(null);
        expect(calls(db).some(call => call.sql.includes('COUNT(DISTINCT'))).to.equal(false);
    });
});

describe('getGovernanceStats index-bounded SQL', function(){
    it('puts an indexed predicate on every polls, votes and delegations read', async function(){
        const db = makeDb();
        await db.getGovernanceStats(config());
        const sql = calls(db).map(call => call.sql);
        const pollRead = sql.find(text => text.includes('FROM polls m'));
        const recentVotes = sql.find(text => text.includes('COUNT(DISTINCT v.action_index)'));
        const pollVotes = sql.find(text => text.includes('FROM votes m'));
        const delegations = sql.find(text => text.includes('FROM vote_delegations m'));
        expect(pollRead).to.include('WHERE m.resolved_block IS NOT NULL');
        expect(recentVotes).to.include('WHERE v.block_index >=');
        expect(pollVotes).to.include('WHERE m.poll_index=?');
        expect(pollVotes).to.include('WHERE e.poll_index=m.poll_index');
        expect(delegations).to.include('WHERE m.tick_id=? AND m.action_index > ?');
    });

    it('reports counting empty and counts_ready true when governance is ready', async function(){
        const db = makeDb();
        const [body] = await db.getGovernanceStats(config());
        expect(body.counting).to.deep.equal([]);
        expect(body.counts_ready).to.equal(true);
    });
});
