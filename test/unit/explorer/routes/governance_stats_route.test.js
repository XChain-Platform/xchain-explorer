'use strict';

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

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const Utility = require('../../../../src/lib/utility.js');
const { expect, makeExplorer, request } = require('./explorer_routing.test/support/helpers.js');
const { createConfigInfoStub, getFullConfig } = require('../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../fixtures/mock-query-args.js');
const { classifyRequest, CATCH_ALL } = require('../../../../src/http/cache_control.js');

const Database = proxyquire('../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const BODY = {
    coin: null, counts_ready: null, polls: null, ballots: null, latest: null, counting: null
};
const POLL = {
    poll_index: '5794', block_index: '68025718', timestamp: '1793135319', source: 'nSource',
    tick: 'MGRTEST', tick_id: '27', question: 'Approve?', options: '["YES","NO"]',
    poll_status: 'finalized', winning_option: '0', fail_reason: null, decided_early: '0',
    weight_mode: 'balance', tally_mode: 'approval', total_weight: '199', total_voters: '2',
    min_voters: '2', min_voters_met: '1', quorum: '0.1', quorum_met: '1', end_block: '68025863',
    effective_close_block: '68025863', resolved_block: '68025863', finalized_action_index: '5800',
    resolved_time: '1793141347'
};

function routeConfig(){
    return makeConfig({ coin: 'TDOGE', type: 'api', data: { method: 'getGovernanceStats' } });
}

function ballotRows(count){
    return Array.from({ length: count }, (_, index) => ({
        action_index: String(5795 + index), choice: String(index % 2),
        block_index: String(68025724 + index), timestamp: String(1793135507 + index),
        address: 'nVoter' + index, replaced: '0'
    }));
}

function indexRows(){
    return [
        { INDEX_NAME: 'block_time_block_index', INDEX_TYPE: 'BTREE', COLUMN_NAME: 'block_time', SEQ_IN_INDEX: 1 },
        { INDEX_NAME: 'block_time_block_index', INDEX_TYPE: 'BTREE', COLUMN_NAME: 'block_index', SEQ_IN_INDEX: 2 }
    ];
}

function queryResult(sql, ballots){
    if(sql.includes("scope='meta'")) return [{ bucket: 'governance.ready', value: '1' }];
    if(sql.includes('FROM polls m')) return [POLL];
    if(sql.includes('SELECT scope, bucket, value')) return [
        { scope: 'gov', bucket: 'polls_finalized', value: '2', last_index: '5800' },
        { scope: 'gov', bucket: 'ballots', value: '3', last_index: '5798' },
        { scope: 'gov_delegations', bucket: '27', value: '1', last_index: '5796' }
    ];
    if(sql.includes('information_schema.STATISTICS')) return indexRows();
    if(sql.includes('COUNT(DISTINCT v.action_index)')) return [{ last_7d: '0' }];
    if(sql.includes('FROM poll_results m')) return [
        { option_index: '0', total_weight: '198', voter_count: '1' },
        { option_index: '1', total_weight: '1', voter_count: '1' }
    ];
    if(sql.includes('FROM votes m')) return ballots;
    if(sql.includes('FROM vote_delegations m')) return [];
    throw new Error('unexpected statement: ' + sql);
}

function makeDb(ballotCount){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    const ballots = ballotRows(ballotCount);
    db.resultCacheGeneration = sinon.stub().resolves(68025863);
    db.doQuery = sinon.stub().callsFake(async (cfg, query) => queryResult(String(query), ballots));
    return db;
}

describe('governance stats route', function(){
    let explorer;

    before(function(){
        const config = getFullConfig();
        config.COIN_AVAILABLE.TDOGE = 'DOGE (testnet)';
        explorer = makeExplorer(config);
    });

    it('resolves governance stats without claiming token stats', async function(){
        const governance = await request(explorer, '/TDOGE/api/stats/governance');
        const tokens = await request(explorer, '/TDOGE/api/stats/tokens');
        expect(governance.cfg.data.method).to.equal('getGovernanceStats');
        expect(tokens.cfg.data.method).to.equal('getTokenStats');
    });

    it('uses the tip cache class', function(){
        expect(classifyRequest('GET', '/TDOGE/api/stats/governance', CATCH_ALL)).to.equal('tip');
    });
});

describe('governance stats OpenAPI contract', function(){
    it('publishes the Governance tag and exact body keys', function(){
        const file = path.join(__dirname, '../../../../docs/openapi.json');
        const spec = JSON.parse(fs.readFileSync(file, 'utf8'));
        const operation = spec.paths['/{COIN}/api/stats/governance'].get;
        const schema = operation.responses['200'].content['application/json'].schema;
        expect(operation.tags).to.deep.equal(['Governance']);
        expect(schema).to.deep.equal({ $ref: '#/components/schemas/GovernanceStats' });
        expect(spec.components.schemas.GovernanceStats.required).to.deep.equal(Object.keys(BODY));
        expect(spec.components.schemas).to.include.all.keys(
            'AddressTabCounts', 'GovernanceStats', 'GovernanceTimelineItem', 'HomeResponse', 'TokenTabCounts'
        );
        const latest = spec.components.schemas.GovernanceStats.properties.latest.properties;
        for(const field of ['decided_early', 'min_voters_met', 'quorum_met']){
            expect(latest[field]).to.deep.equal({ type: 'integer', enum: [0, 1] });
            expect(latest[field].enum.every(Number.isInteger)).to.equal(true);
        }
    });
});

describe('governance stats result cache', function(){
    afterEach(function(){ sinon.restore(); });

    it('runs reader statements once for identical requests at one tip', async function(){
        const db = makeDb(3);
        const first = await db.getData(routeConfig());
        const [body] = first;
        const statements = db.doQuery.callCount;
        const second = await db.getData(routeConfig());
        expect(Number.isInteger(body.latest.decided_early)).to.equal(true);
        expect(Number.isInteger(body.latest.min_voters_met)).to.equal(true);
        expect(Number.isInteger(body.latest.quorum_met)).to.equal(true);
        expect(body.latest.decided_early).to.equal(0);
        expect(body.latest.min_voters_met).to.equal(1);
        expect(body.latest.quorum_met).to.equal(1);
        expect(statements).to.be.greaterThan(0);
        expect(db.doQuery.callCount).to.equal(statements);
        expect(second).to.deep.equal(first);
        expect(db.resultCacheGeneration.callCount).to.equal(2);
    });

    it('keeps the statement count fixed for three and 600 ballots', async function(){
        const small = makeDb(3);
        await small.getData(routeConfig());
        const smallCount = small.doQuery.callCount;
        const large = makeDb(600);
        const [body] = await large.getData(routeConfig());
        expect(large.doQuery.callCount).to.equal(smallCount);
        expect(smallCount).to.be.greaterThan(0);
        expect(body.latest.timeline_truncated).to.equal(true);
    });
});
