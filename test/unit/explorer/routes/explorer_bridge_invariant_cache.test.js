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

const express    = require('express');
const request    = require('supertest');
const sinon      = require('sinon');
const { expect } = require('chai');
const { mountBridgePanelRoutes } = require('../../../../src/http/bridge_panel_routes.js');

const RESULT = {
    FUFU: { DOGE: { escrow: '4', supply: '4', in_flight: '0', delta: '0', finalized_policy_seq: null } }
};

function countingApp(hub){
    let statements = 0;
    const db = { async doQuery(){ return []; } };
    const realQuery = db.doQuery.bind(db);
    db.doQuery = async function(...args){ statements++; return realQuery(...args); };
    const app = express();
    mountBridgePanelRoutes(app, () => ({ db }), hub);
    return { app, statements: () => statements };
}

async function requestBatch(size){
    const hub = { call: sinon.stub().callsFake(async () => {
        await new Promise(resolve => setImmediate(resolve));
        return RESULT;
    }) };
    const counted = countingApp(hub);
    const responses = await Promise.all(Array.from({ length: size }, () =>
        request(counted.app).get('/BTC/api/bridge-invariant/FUFU')));
    return { responses, rpcCalls: hub.call.callCount, statements: counted.statements() };
}

async function verifyStatementAndFlightScaling(){
    const five = await requestBatch(5);
    const fifty = await requestBatch(50);
    expect(five.statements).to.equal(0);
    expect(fifty.statements).to.equal(five.statements);
    expect(five.rpcCalls).to.equal(1);
    expect(fifty.rpcCalls).to.equal(five.rpcCalls);
    for(const res of five.responses.concat(fifty.responses)){
        expect(res.status).to.equal(200);
        expect(res.text).to.equal(JSON.stringify(RESULT));
    }
}

async function verifyFreshnessAndKeys(){
    let now = 1000;
    sinon.stub(Date, 'now').callsFake(() => now);
    const results = [RESULT, { FUFU: { BTC: { delta: '1' } } }, { BAR: {} }, { FUFU: { DOGE: { delta: '2' } } }];
    const hub = { call: sinon.stub().callsFake(async () => results.shift()) };
    const { app } = countingApp(hub);
    const fresh = await request(app).get('/BTC/api/bridge-invariant/FUFU');
    now = 5999;
    const cached = await request(app).get('/BTC/api/bridge-invariant/FUFU');
    await request(app).get('/DOGE/api/bridge-invariant/FUFU');
    await request(app).get('/BTC/api/bridge-invariant/BAR');
    now = 6000;
    const expired = await request(app).get('/BTC/api/bridge-invariant/FUFU');
    expect(cached.text).to.equal(fresh.text);
    expect(expired.body.FUFU.DOGE.delta).to.equal('2');
    expect(hub.call.callCount).to.equal(4);
}

async function verifyErrorsAreNotCached(){
    const outcomes = [
        { result: null, out: { allEndpointsMethodNotFound: true } },
        { result: null },
        { result: { status: 'degraded' } },
        { error: new Error('hub unavailable') },
        { result: RESULT }
    ];
    const hub = { call: sinon.stub().callsFake(async (_body, options) => {
        const outcome = outcomes.shift();
        if(outcome.out) Object.assign(options.out, outcome.out);
        if(outcome.error) throw outcome.error;
        return outcome.result;
    }) };
    const { app } = countingApp(hub);
    const responses = [];
    for(let i = 0; i < 5; i++) responses.push(await request(app).get('/BTC/api/bridge-invariant/FUFU'));
    expect(responses.map(res => res.status)).to.deep.equal([200, 503, 503, 503, 200]);
    expect(responses[0].body.reason).to.equal('HUB_METHOD_MISSING');
    expect(responses[4].text).to.equal(JSON.stringify(RESULT));
    expect(hub.call.callCount).to.equal(5);
}

describe('explorer bridge-invariant result cache', function(){
    afterEach(() => sinon.restore());

    it('single-flights successful reads without changing responses or database work', async function(){
        await verifyStatementAndFlightScaling();
        await verifyFreshnessAndKeys();
        await verifyErrorsAreNotCached();
    });
});
