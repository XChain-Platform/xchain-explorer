'use strict';

// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const assert = require('node:assert/strict');
const readers = require('../../../../src/db/readers/entities/lookups.js');
const { methods } = require('../../../../src/explorer/files.js');
const { stampCacheHeaders } = require('../../../../src/http/cache_control.js');
const { mockRes } = require('../../../fixtures/mock-query-args.js');

function makeDb({ unknown = false, unavailable, raw = Buffer.from('file bytes') } = {}) {
    const calls = { metadata: 0, decoder: 0 };
    const db = Object.create(readers);
    db.pools = { TDOGE: {} };
    db.decoderDb = unavailable === 'unconfigured' ? {} : { TDOGE: 'decoder' };
    db.util = { isNull: value => value == null };
    db.getMultipartFileRaw = async () => ({ kind: 'none' });
    db.getGatedFileRaw = async () => [];
    db.doQuery = async () => {
        calls.metadata++;
        return unknown ? [] : [{ hash: 'abc123', type: 'image/png', block_index: 100 }];
    };
    db.doDecoderQuery = async (_config, query, args) => {
        calls.decoder++;
        assert.match(query, /SELECT t1.raw_data, t1.data/);
        assert.deepEqual(args, ['abc123']);
        if(unavailable === 'unreachable') throw new Error('decoder unavailable');
        return unavailable === 'missing' ? [] : [{ raw_data: raw, data: 'FILE|0|image.png|image/png|' }];
    };
    return { db, calls };
}

async function request(db) {
    const explorer = Object.create(methods);
    explorer.db = db;
    explorer.util = { isSafeIntegerParam: () => true };
    const res = mockRes();
    await explorer.processFileRawRequest({ params: { coin: 'tdoge', actionIndex: '42' } }, res);
    return res;
}

const checks = [
    ['bytes: 200, no error code', async () => {
        const { db, calls } = makeDb();
        const res = await request(db);
        assert.equal(res._status, 200);
        assert.deepEqual(res._body, Buffer.from('file bytes'));
        assert.deepEqual(calls, { metadata: 1, decoder: 1 });
    }],
    ['no content: 404 FILE_NO_CONTENT', async () => {
        const { db, calls } = makeDb({ raw: null });
        db.resolveCoinNetwork = db.getCoinFreshness = async () => {
            assert.fail('No additional finality query is needed for a no-store response');
        };
        const res = await request(db);
        assert.equal(res._status, 404);
        assert.deepEqual(res._body, {
            error: 'This file was published without any content.', code: 'FILE_NO_CONTENT'
        });
        assert.equal(res._headers['Cache-Control'], 'no-store');
        res.setHeader = res.set;
        stampCacheHeaders(res, 'immutable', res._status);
        assert.equal(res._headers['Cache-Control'], 'no-store');
        assert.deepEqual(calls, { metadata: 1, decoder: 1 });
    }],
    ['unknown action: 404 NOT_FOUND', async () => {
        const { db, calls } = makeDb({ unknown: true });
        const res = await request(db);
        assert.equal(res._status, 404);
        assert.deepEqual(res._body, { error: 'Not found', code: 'NOT_FOUND' });
        assert.deepEqual(calls, { metadata: 1, decoder: 0 });
    }],
    ['decoder unavailable or missing: 404 NOT_FOUND', async () => {
        for(const unavailable of ['unreachable', 'unconfigured', 'missing']) {
            const { db, calls } = makeDb({ unavailable });
            const res = await request(db);
            assert.equal(res._status, 404, unavailable);
            assert.deepEqual(res._body, { error: 'Not found', code: 'NOT_FOUND' }, unavailable);
            assert.deepEqual(calls, { metadata: 1, decoder: unavailable === 'unconfigured' ? 0 : 1 });
        }
    }],
    ['existing readers retain null and zero-length byte behavior', async () => {
        const config = { coin: 'TDOGE' };
        const { db } = makeDb({ raw: null });
        assert.equal(await db.getFileRaw(config, 42), null);
        for(const unavailable of ['unreachable', 'unconfigured', 'missing']) {
            const { db: unavailableDb } = makeDb({ unavailable });
            assert.equal(await unavailableDb.getFileRaw(config, 42), null, unavailable);
        }
        const { db: emptyDb } = makeDb({ raw: Buffer.alloc(0) });
        assert.deepEqual((await emptyDb.getFileRaw(config, 42)).raw_data, Buffer.alloc(0));
        const res = await request(emptyDb);
        assert.equal(res._status, 200);
        assert.deepEqual(res._body, Buffer.alloc(0));
    }],
];

if(require.main === module) {
    (async () => {
        let failed = 0;
        for(const [name, check] of checks) {
            try { await check(); console.log('PASS ' + name); }
            catch(error) { failed++; console.error('FAIL ' + name + ': ' + error.message); }
        }
        console.log(`${checks.length - failed} passed, ${failed} failed`);
        process.exitCode = failed ? 1 : 0;
    })();
} else {
    describe('FILE raw content availability', () => {
        for(const [name, check] of checks) it(name, check);
    });
}
