/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 *********************************************************************/

'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const proxyquire = require('proxyquire');
const { JSDOM } = require('jsdom');
const Utility = require('../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../fixtures/mock-config.js');
const SOURCE = require('../../helpers/content-source.js');

const Database = proxyquire('../../../src/db/index.js', {
    './connection.js': proxyquire('../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const ACTION_HTML = fs.readFileSync(SOURCE.HTML_DIR + '/action.html', 'utf8');
const CLIENT_SRC = SOURCE.clientSource();
const JQUERY_SRC = fs.readFileSync(SOURCE.JS_DIR + '/jquery.min.js', 'utf8');
const POLL_RENDER_SRC = fs.readFileSync(SOURCE.JS_DIR + '/poll_tally_render.js', 'utf8');
const BALLOT_QUERY = /FROM\s+votes\s+v\b/;
const config = { coin: 'BTC', data: {} };

describe('VOTE detail structure', function () {
    it('keeps afterMain within the function length limit', function () {
        const source = fs.readFileSync(SOURCE.ROOT + '/src/action-detail/governance.js', 'utf8');
        const method = source.match(/^    async afterMain\(\{ db, config, action_index \}, data\)[\s\S]*?^    },/m);

        assert.ok(method);
        assert.ok(method[0].split('\n').length <= 60);
    });
});

function makeDb(mainRow) {
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo) });
    db.queries = [];
    db.doQuery = async (cfg, statement) => {
        const query = String(statement);
        db.queries.push(query);
        if(query.includes('vote_delegations')) return [mainRow];
        return [];
    };
    db.getActionType = async () => 'VOTE';
    db.getActionFeeData = async () => null;
    db.getTransactionData = async () => null;
    return db;
}

function mainRow(action_format) {
    return {
        action: 'VOTE',
        action_format,
        action_index: 6749,
        source: 'DAddressVoter111111111111111111',
        poll_status: null,
        delegator: null,
        status: 'invalid: refused',
        block_index: 6750,
        timestamp: 1785280000,
        tx_hash: 'vote-tx-hash',
        tx_index: 77
    };
}

function boot() {
    const dom = new JSDOM('<!doctype html><html><body>' + ACTION_HTML + '</body></html>', {
        runScripts: 'outside-only',
        url: 'https://xchain.test/TDOGE/action/6749'
    });
    const win = dom.window;
    win.numeral = function(value){ return { format: function(){ return String(value); } }; };
    win.math = { bignumber: Number, multiply: (a, b) => Number(a) * Number(b),
        format: (value, options) => Number(value).toFixed(options.precision) };
    win.eval(JQUERY_SRC);
    win.jQuery.fn.ready = function(){ return this; };
    win.eval(CLIENT_SRC);
    win.eval(POLL_RENDER_SRC);
    win.XC.coin = 'TDOGE';
    win.XC.network = 'testnet';
    win.XC.status = { available: { TDOGE: {} } };
    win.XC.fee_preferences = { 0: 'default' };
    return win;
}

describe('VOTE detail classification follows action_format', function () {
    it('keeps a refused rowless format 3 action out of ballot queries', async function () {
        const db = makeDb(mainRow(3));
        const data = await db.getActionData(config, 6749);

        assert.equal(data.vote_kind, 'delegation');
        assert.equal(db.queries.filter((query) => BALLOT_QUERY.test(query)).length, 0);
    });

    it('runs a ballot query for a format 1 action', async function () {
        const db = makeDb(mainRow(1));
        const data = await db.getActionData(config, 6749);

        assert.equal(data.vote_kind, 'ballot');
        assert.equal(db.queries.filter((query) => BALLOT_QUERY.test(query)).length, 1);
    });
});

describe('client: rowless VOTE delegation', function () {
    it('shows that no delegation was recorded without calling it a clear', function () {
        const win = boot();
        win.showVoteDetails({ vote_kind: 'delegation', action_format: 3, delegator: null,
            delegation_tick: null, delegate_to: null });

        assert.equal(win.jQuery('.vote-deleg-token').text().trim(),
            'No delegation recorded (action refused or not applied)');
        assert.equal(win.jQuery('.vote-delegator').text().trim(), '-');
        assert.equal(win.jQuery('.vote-delegate-to').text().trim(), '-');
        assert.equal(win.jQuery('.vote-delegate-to .badge').length, 0);
    });
});
