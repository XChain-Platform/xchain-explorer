// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

'use strict';

const { expect } = require('chai');
const { sendResponse } = require('../../../../src/explorer/request/send_response.js');
const { assembleResponse } = require('../../../../src/explorer/request/assemble_response.js');

function makeAssemblerExplorer(){
    return {
        util: {
            isNull: value => value === null || value === undefined,
            isNumeric: value => typeof value === 'number' && Number.isFinite(value),
            ksort: value => Object.keys(value).sort().reduce((sorted, key) => {
                sorted[key] = value[key];
                return sorted;
            }, Array.isArray(value) ? [] : {})
        }
    };
}

function makeHarness(){
    const calls = { headers: {}, statuses: [], bodies: [], costs: [] };
    const explorer = {
        headers: { 'Cache-Control': 'no-store' },
        util: {
            getTimer: () => 37,
            getTimerString: milliseconds => `${milliseconds}ms`,
            isNull: value => value === null || value === undefined,
            jsonStringify: value => JSON.stringify(value)
        }
    };
    const req = { path: '/api/blocks/42' };
    const res = {
        set(name, value){
            if(typeof name === 'object')
                Object.assign(calls.headers, name);
            else
                calls.headers[name] = value;
        },
        status(code){
            calls.statuses.push(code);
        },
        send(body){
            calls.bodies.push(body);
        }
    };
    const st = {
        debugTimer: { started: true },
        cfg: { coin: 'XCH', type: 'api', file: 'blocks', data: {} },
        response: { code: 201, json: { block: 42 }, html: null, time: null }
    };
    const host = {
        configEnv: () => ({ DEBUG: false }),
        stats: { record: cost => calls.costs.push(cost), slow: () => {} }
    };
    return { calls, explorer, req, res, st, host };
}

describe('sendResponse', function () {
    it('writes the JSON response and records its cost once', function () {
        const { calls, explorer, req, res, st, host } = makeHarness();

        sendResponse(explorer, req, res, st, host);

        expect(calls.statuses).to.deep.equal([201]);
        expect(calls.headers).to.deep.equal({
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8'
        });
        expect(calls.bodies).to.deep.equal(['{"block":42,"runtime":"37ms"}']);
        expect(calls.costs).to.deep.equal([37]);
    });

    it('applies freshness headers and metadata from the request state', function () {
        const { calls, explorer, req, res, st, host } = makeHarness();
        st.freshness = {
            stale: true,
            tip_block: 140,
            tip_age_seconds: 12,
            replica_halted: false
        };

        sendResponse(explorer, req, res, st, host);

        expect(calls.headers).to.include({
            'XChain-Freshness': 'stale',
            'XChain-Tip-Block': '140',
            'XChain-Tip-Age-S': '12'
        });
        expect(JSON.parse(calls.bodies[0]).freshness).to.deep.equal({
            stale: true,
            tip_block: 140,
            tip_age_seconds: 12,
            replica_halted: false
        });
        expect(calls.costs).to.deep.equal([37]);
    });
});

describe('assembleResponse', function () {
    it('leaves string API data unchanged', function () {
        const action = 'SEND|1|XCHAIN|1|destination';
        const state = {
            cfg: { type: 'api', data: { method: 'getTransactionState' } },
            data: { data: action, tx_hash: 'eea1' },
            response: {}
        };

        expect(() => assembleResponse(makeAssemblerExplorer(), state)).not.to.throw();
        expect(state.response.json.data).to.equal(action);
    });

    it('sorts each row in array API data', function () {
        const state = {
            cfg: { type: 'api', data: { method: 'getRows' } },
            data: { data: [{ zebra: 1, alpha: 2 }, { yellow: 3, beta: 4 }] },
            response: {}
        };

        assembleResponse(makeAssemblerExplorer(), state);

        expect(Object.keys(state.response.json.data[0])).to.deep.equal(['alpha', 'zebra']);
        expect(Object.keys(state.response.json.data[1])).to.deep.equal(['beta', 'yellow']);
    });
});
