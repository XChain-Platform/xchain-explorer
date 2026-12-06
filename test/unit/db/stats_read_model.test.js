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
 ********************************************************************/

'use strict';

const assert = require('assert');
const sinon = require('sinon');

const { statsReadiness } = require('../../../src/db/stats_read_model.js');

function makeDb(rows){
    return {
        configInfo: { env: {} },
        _reorgGen: { BTC: 0 },
        doQuery: sinon.stub().resolves(rows)
    };
}

const config = { coin: 'BTC' };

afterEach(function(){
    sinon.restore();
});

describe('stats readiness read model', function(){
    it('reports ready and counting families from one parameterized statement', async function(){
        const db = makeDb([
            { bucket: 'actions.ready', value: 1 },
            { bucket: 'tokens.ready', value: 0 }
        ]);

        const result = await statsReadiness(db, config, ['tokens', 'actions', 'holders']);

        assert.deepStrictEqual(result, {
            ready: { tokens: false, actions: true, holders: false },
            counting: ['holders', 'tokens']
        });
        assert.strictEqual(db.doQuery.callCount, 1);
        assert.strictEqual(db.doQuery.firstCall.args[1],
            "SELECT bucket, value FROM stats_counts WHERE scope='meta' AND bucket IN (?,?,?)");
        assert.deepStrictEqual(db.doQuery.firstCall.args[2],
            ['tokens.ready', 'actions.ready', 'holders.ready']);
    });

    it('treats every family as counting when stats_counts is missing', async function(){
        const db = makeDb();
        const cause = Object.assign(new Error('missing table'), { code: 'ER_NO_SUCH_TABLE' });
        db.doQuery.rejects(Object.assign(new Error('query failed'), { cause }));

        const result = await statsReadiness(db, config, ['tokens', 'actions']);

        assert.deepStrictEqual(result, {
            ready: { tokens: false, actions: false },
            counting: ['actions', 'tokens']
        });
        assert.strictEqual(db.doQuery.callCount, 1);
    });

    it('rethrows errors other than a missing stats_counts table', async function(){
        const db = makeDb();
        const failure = Object.assign(new Error('connection lost'), { code: 'ER_SERVER_GONE_ERROR' });
        db.doQuery.rejects(failure);

        await assert.rejects(statsReadiness(db, config, ['actions']), err => err === failure);
    });
});

describe('stats readiness read model', function(){
    it('runs one statement per cache window and refreshes after expiry', async function(){
        const clock = sinon.useFakeTimers({ now: 1000, toFake: ['Date'] });
        const db = makeDb([{ bucket: 'actions.ready', value: 1 }]);
        db.configInfo.env.EXPLORER_STATS_READY_CACHE_MS = '100';

        const first = await statsReadiness(db, config, ['actions']);
        const cached = await statsReadiness(db, config, ['actions']);
        clock.tick(101);
        db.doQuery.resolves([{ bucket: 'actions.ready', value: 0 }]);
        const refreshed = await statsReadiness(db, config, ['actions']);

        assert.deepStrictEqual(first.counting, []);
        assert.deepStrictEqual(cached.counting, []);
        assert.deepStrictEqual(refreshed.counting, ['actions']);
        assert.strictEqual(db.doQuery.callCount, 2);
    });

    it('shares one in-flight statement for simultaneous cold reads', async function(){
        const db = makeDb();
        let release;
        db.doQuery.callsFake(() => new Promise(resolve => { release = resolve; }));

        const first = statsReadiness(db, config, ['actions']);
        const second = statsReadiness(db, config, ['actions']);
        release([{ bucket: 'actions.ready', value: 1 }]);
        const results = await Promise.all([first, second]);

        assert.strictEqual(db.doQuery.callCount, 1);
        assert.deepStrictEqual(results[0], results[1]);
    });
});

describe('stats readiness read model', function(){
    it('queries families missing from a warm cache instead of treating them as counting', async function(){
        const db = makeDb([{ bucket: 'actions.ready', value: 1 }]);

        await statsReadiness(db, config, ['actions']);
        db.doQuery.resolves([{ bucket: 'tokens.ready', value: 1 }]);
        const result = await statsReadiness(db, config, ['actions', 'tokens']);

        assert.deepStrictEqual(result, {
            ready: { actions: true, tokens: true },
            counting: []
        });
        assert.strictEqual(db.doQuery.callCount, 2);
        assert.deepStrictEqual(db.doQuery.secondCall.args[2], ['tokens.ready']);
    });

    it('invalidates cached ready flags when a partial load finds no stats table', async function(){
        const db = makeDb([{ bucket: 'actions.ready', value: 1 }]);

        await statsReadiness(db, config, ['actions']);
        const cause = Object.assign(new Error('missing table'), { code: 'ER_NO_SUCH_TABLE' });
        db.doQuery.rejects(Object.assign(new Error('query failed'), { cause }));
        const result = await statsReadiness(db, config, ['actions', 'tokens']);

        assert.deepStrictEqual(result, {
            ready: { actions: false, tokens: false },
            counting: ['actions', 'tokens']
        });
        assert.strictEqual(db.doQuery.callCount, 2);
        assert.deepStrictEqual(db.doQuery.secondCall.args[2], ['tokens.ready']);
    });

    it('queries missing families after a different in-flight read completes', async function(){
        const db = makeDb();
        let release;
        db.doQuery.onFirstCall().callsFake(() =>
            new Promise(resolve => { release = resolve; }));
        db.doQuery.onSecondCall().resolves([{ bucket: 'tokens.ready', value: 1 }]);

        const actions = statsReadiness(db, config, ['actions']);
        const tokens = statsReadiness(db, config, ['tokens']);
        release([{ bucket: 'actions.ready', value: 1 }]);
        const results = await Promise.all([actions, tokens]);

        assert.deepStrictEqual(results, [
            { ready: { actions: true }, counting: [] },
            { ready: { tokens: true }, counting: [] }
        ]);
        assert.strictEqual(db.doQuery.callCount, 2);
        assert.deepStrictEqual(db.doQuery.secondCall.args[2], ['tokens.ready']);
    });
});

describe('stats readiness read model', function(){
    it('uses one statement for both one-family and twelve-family reads', async function(){
        const one = makeDb([]);
        const twelve = makeDb([]);
        const families = Array.from({ length: 12 }, (_, index) => 'family' + index);

        await statsReadiness(one, config, ['actions']);
        await statsReadiness(twelve, config, families);

        assert.strictEqual(one.doQuery.callCount, 1);
        assert.strictEqual(twelve.doQuery.callCount, 1);
        assert.strictEqual(twelve.doQuery.firstCall.args[2].length, 12);
    });

    it('invalidates the coin cache when its reorg generation changes', async function(){
        const db = makeDb([{ bucket: 'actions.ready', value: 1 }]);

        await statsReadiness(db, config, ['actions']);
        db._reorgGen.BTC += 1;
        await statsReadiness(db, config, ['actions']);

        assert.strictEqual(db.doQuery.callCount, 2);
    });
});
