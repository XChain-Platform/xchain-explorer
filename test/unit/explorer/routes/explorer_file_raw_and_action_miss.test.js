'use strict';

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const proxyquire = require('proxyquire');
const sinon      = require('sinon');
const zlib       = require('zlib');
const crypto     = require('crypto');
const { Writable } = require('stream');
const { expect } = require('chai');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');
const { mockRes }              = require('../../../fixtures/mock-query-args.js');
const fileRoutes = require('../../../../src/explorer/files.js');
const { safeAttachmentFilename } = fileRoutes;
const iconFetch = require('../../../../src/icons/downloader/fetch.js');
const coins = require('../../../../src/coins');
const FINALITY_DEPTH = coins.resolveConfirmations({}, 'regtest').DOGE;

// Build an explorer with heavy dependencies stubbed, then hand it the db under test.
function makeExplorer(db) {
    const explorer = Object.create(fileRoutes.methods);
    explorer.db = db;
    explorer.util = {
        isSafeIntegerParam: value => /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value))
    };
    return explorer;
}

function makeFullExplorer(db) {
    const XChainExplorer = proxyquire('../../../../src/XChainExplorer.js', {
        express:  { Router: () => ({ get: () => {}, use: () => {} }), static: () => {} },
        axios:    {},
        './db/index.js': function() { this.init = () => {}; }
    });
    const app = { get: () => {}, post: () => {}, use: () => {}, listen: () => {} };
    const explorer = new XChainExplorer(app, createConfigInfoStub());
    explorer.db = db;
    return explorer;
}

function fileReq(actionIndex) {
    return { params: { coin: 'rdoge', actionIndex: String(actionIndex) } };
}

function writableRes(method = 'GET') {
    const chunks = [];
    const res = new Writable({
        write(chunk, _encoding, done) { chunks.push(Buffer.from(chunk)); done(); }
    });
    res.req = { method };
    res._headers = {};
    res.set = (name, value) => { res._headers[name] = value; return res; };
    res.send = sinon.spy(() => res);
    res.flushHeaders = sinon.spy();
    res.bytes = () => Buffer.concat(chunks);
    return res;
}

function stalledWritableRes() {
    const res = new Writable({
        highWaterMark: 16 * 1024,
        write() { /* Hold the callback to model a client that does not read. */ }
    });
    res.req = { method: 'GET' };
    res._headers = {};
    res.set = (name, value) => { res._headers[name] = value; return res; };
    res.send = sinon.spy(body => { res.end(body); return res; });
    res.flushHeaders = sinon.spy();
    return res;
}

const CIPHERTEXT = Buffer.from([1, 2, 3, 4]);

// Serve one gated FILE whose ciphertext is CIPHERTEXT, with the name lookup under test.
function gatedDb(getActionData, confirmations = FINALITY_DEPTH) {
    return {
        pools: { RDOGE: {} },
        getGatedFileRaw: sinon.stub().resolves([{ raw_data: CIPHERTEXT, block_index: 100 }]),
        getFileRaw: sinon.stub().resolves(null),
        getActionData,
        resolveCoinNetwork: sinon.stub().resolves({ coin: 'DOGE', network: 'regtest' }),
        getCoinFreshness: sinon.stub().resolves({
            stale: false, replica_halted: false, tip_block: 99 + confirmations
        })
    };
}

describe('XChainExplorer#processFileRawRequest gated filename', function () {
    it('rejects an unsafe action index before reading either file table', async function () {
        const db = gatedDb(sinon.stub().resolves({ name: 'secret.bin' }));
        const explorer = makeExplorer(db);
        const res = mockRes();

        await explorer.processFileRawRequest(fileReq('9007199254740992'), res);

        expect(res._status).to.equal(400);
        expect(res._body).to.include({ code: 'INVALID_ACTION_INDEX' });
        expect(db.getGatedFileRaw.called).to.equal(false);
        expect(db.getFileRaw.called).to.equal(false);
    });

    it('names a gated download from the action NAME, both filename legs', async function () {
        const getActionData = sinon.stub().resolves({ name: 'report.pdf' });
        const explorer = makeExplorer(gatedDb(getActionData));
        const res = mockRes();

        const ret = await explorer.processFileRawRequest(fileReq(1186), res);

        expect(ret).to.equal(res, 'res.send returns res, not a promise');
        expect(res._body).to.equal(CIPHERTEXT);
        expect(res._headers['X-XChain-Stored-Form']).to.equal('encrypted');
        expect(res._headers['Content-Type']).to.equal('application/octet-stream');
        expect(res._headers['Content-Disposition'])
            .to.equal("attachment; filename=\"report.pdf\"; filename*=UTF-8''report.pdf");
        expect(getActionData.calledOnce).to.be.true;
        expect(getActionData.firstCall.args[0]).to.deep.equal({ coin: 'RDOGE', data: {} });
        expect(getActionData.firstCall.args[1]).to.equal(1186);
    });

    it('switches from tip to immutable caching at the finality boundary', async function () {
        const shallow = mockRes();
        await makeExplorer(gatedDb(sinon.stub().resolves(null), FINALITY_DEPTH - 1))
            .processFileRawRequest(fileReq(8), shallow);
        expect(shallow._headers['Cache-Control']).to.equal('public, max-age=5, stale-while-revalidate=10');

        const final = mockRes();
        await makeExplorer(gatedDb(sinon.stub().resolves(null), FINALITY_DEPTH))
            .processFileRawRequest(fileReq(8), final);
        expect(final._headers['Cache-Control']).to.equal('public, max-age=31536000, immutable');
    });

    it('strips CR/LF from a hostile name so it cannot inject a second header', async function () {
        const explorer = makeExplorer(gatedDb(sinon.stub().resolves({ name: 'a\r\nSet-Cookie: x="1"é.txt' })));
        const res = mockRes();

        await explorer.processFileRawRequest(fileReq(7), res);

        const cd = res._headers['Content-Disposition'];
        expect(cd).to.not.match(/[\r\n]/);
        expect(cd).to.equal(
            "attachment; filename=\"aSet-Cookie: x=_1__.txt\"; filename*=UTF-8''aSet-Cookie%3A%20x%3D%221%22%C3%A9.txt"
        );
    });
});

describe('XChainExplorer#processFileRawRequest gated filename', function () {
    it('serves the ciphertext unnamed when the name lookup fails or is empty', async function () {
        for (const getActionData of [
            sinon.stub().rejects(new Error('db down')),
            sinon.stub().resolves(null),
            sinon.stub().resolves({ name: '\r\n' })
        ]) {
            const explorer = makeExplorer(gatedDb(getActionData));
            const res = mockRes();
            await explorer.processFileRawRequest(fileReq(9), res);
            expect(res._body).to.equal(CIPHERTEXT);
            expect(res._headers).to.not.have.property('Content-Disposition');
        }
    });
});

describe('XChainExplorer#processFileRawRequest plain filename', function () {
    it('never resolves a name for a non-gated FILE, which keeps its plain attachment', async function () {
        const getActionData = sinon.stub().resolves({ name: 'x.html' });
        const explorer = makeExplorer({
            pools: { RDOGE: {} },
            getGatedFileRaw: sinon.stub().resolves([]),
            getFileRaw: sinon.stub().resolves({ type: 'text/html', data: Buffer.from('<b>'), compressed: 0 }),
            getActionData
        });
        const res = mockRes();

        await explorer.processFileRawRequest(fileReq(3), res);

        expect(getActionData.called).to.be.false;
        expect(res._headers['Content-Disposition']).to.equal('attachment');
    });

    it('safeAttachmentFilename answers null for a name that is empty after stripping', function () {
        expect(safeAttachmentFilename('\u0000\r\n ')).to.equal(null);
    });

    it('uses FILE rank metadata for route and icon reads', async function () {
        const original = Buffer.from('selected FILE payload '.repeat(20));
        const stored = zlib.deflateRawSync(original);
        const raw = 'FILE|0|a.txt|text/plain|A|memo';
        const compressed = 'FILE|0|b.txt|text/plain|B|memo|||||1';
        const file = { raw_data: stored, type: 'text/plain', data: 'BATCH|0|' + raw + ';' + compressed,
            fileOrdinal: 1, fileCount: 2 };
        const db = { pools: { RDOGE: {} }, getGatedFileRaw: sinon.stub().resolves([]),
            getFileRaw: sinon.stub().resolves(file) };
        const res = writableRes();

        await makeExplorer(db).sendStoredFileBytes(res, file);
        const icon = await iconFetch.fetchActionFileBytes(
            { explorer: { db } }, { index: '8' }, { poolKey: 'RDOGE' });

        expect(res.bytes().equals(original)).to.equal(true);
        expect(icon.equals(original)).to.equal(true);
    });
});

function repeatedHashedPayload(blockCount, copies) {
    const chunks = [];
    for(let i = 0; i < blockCount; i++)
        chunks.push(crypto.createHash('sha256').update(String(i)).digest());
    const block = Buffer.concat(chunks);
    return Buffer.concat(Array(copies).fill(block));
}

function actionFileDb(file) {
    return {
        pools: { RDOGE: {} },
        getGatedFileRaw: sinon.stub().resolves([]),
        getFileRaw: sinon.stub().resolves(file)
    };
}

async function expectRejected(promise, message) {
    let error = null;
    try { await promise; } catch(caught) { error = caught; }
    expect(error).to.be.an('error');
    expect(error.message).to.include(message);
}

const COMPRESSED_FILE = 'FILE|0|icon.bin|application/octet-stream|B|memo|||||1';

describe('XChainExplorer#processFileRawRequest plain filename', function () {
    it('streams inflated FILE bytes instead of handing a full buffer to send', async function () {
        const original = repeatedHashedPayload(512, 8);
        const stored = zlib.deflateRawSync(original);
        const file = { raw_data: stored, type: 'text/plain', data: COMPRESSED_FILE };
        const res = writableRes();

        await makeExplorer({}).sendStoredFileBytes(res, file);

        expect(res.send.called).to.equal(false);
        expect(res.bytes().equals(original)).to.equal(true);
        expect(res._headers['Content-Length']).to.equal(String(original.length));
    });

    it('answers HEAD with the inflated length and no body', async function () {
        const original = Buffer.from('head response body '.repeat(100));
        const file = { raw_data: zlib.deflateRawSync(original), type: 'text/plain', data: COMPRESSED_FILE };
        const res = writableRes('HEAD');

        await makeExplorer({}).sendStoredFileBytes(res, file);

        expect(res.bytes()).to.have.lengthOf(0);
        expect(res._headers['Content-Length']).to.equal(String(original.length));
    });

    it('retains only a bounded chunk while a client stops reading', async function () {
        const original = repeatedHashedPayload(512, 128);
        const stored = zlib.deflateRawSync(original);
        const res = stalledWritableRes();
        const pending = makeExplorer({}).sendStoredFileBytes(res, {
            raw_data: stored, type: 'text/plain', data: COMPRESSED_FILE
        });
        let settled = false;
        pending.then(() => { settled = true; }, () => { settled = true; });
        try {
            await new Promise(resolve => setTimeout(resolve, 100));
            expect(stored.length * 150).to.be.at.least(original.length);
            expect(settled).to.equal(false);
            expect(res.writableLength).to.be.below(256 * 1024);
        } finally {
            res.destroy();
            await pending;
        }
    });
});

describe('icon action FILE byte cap', function () {
    it('rejects inflated bytes above the configured icon cap', async function () {
        const original = repeatedHashedPayload(512, 64);
        const stored = zlib.deflateRawSync(original);
        expect(stored.length).to.be.below(64 * 1024);
        expect(stored.length * 150).to.be.above(64 * 1024);
        const db = actionFileDb({ raw_data: stored, data: COMPRESSED_FILE });

        await expectRejected(iconFetch.fetchActionFileBytes(
            { explorer: { db }, cfg: { maxBytes: 64 * 1024 } },
            { index: '10' }, { poolKey: 'RDOGE' }
        ), 'RATIO_GUARD_TRIPPED');
    });

    it('rejects oversized stored bytes before trying to inflate them', async function () {
        const db = actionFileDb({ raw_data: Buffer.alloc(65, 0xff), data: COMPRESSED_FILE });
        await expectRejected(iconFetch.fetchActionFileBytes(
            { explorer: { db }, cfg: { maxBytes: 64 } },
            { index: '11' }, { poolKey: 'RDOGE' }
        ), 'stored bytes exceed the 64-byte icon cap');
    });

    it('returns inflated bytes when both stored and served forms fit', async function () {
        const original = repeatedHashedPayload(32, 2);
        const db = actionFileDb({ raw_data: zlib.deflateRawSync(original), data: COMPRESSED_FILE });
        const bytes = await iconFetch.fetchActionFileBytes(
            { explorer: { db }, cfg: { maxBytes: 64 * 1024 } },
            { index: '12' }, { poolKey: 'RDOGE' }
        );
        expect(bytes.equals(original)).to.equal(true);
    });

    it('uses the default cap when the downloader has no config', async function () {
        const original = repeatedHashedPayload(512, 384);
        const stored = zlib.deflateRawSync(original);
        expect(stored.length).to.be.below(5 * 1024 * 1024);
        expect(stored.length * 150).to.be.above(original.length);
        const db = actionFileDb({ raw_data: stored, data: COMPRESSED_FILE });
        await expectRejected(iconFetch.fetchActionFileBytes(
            { explorer: { db } }, { index: '13' }, { poolKey: 'RDOGE' }
        ), 'RATIO_GUARD_TRIPPED');
    });
});

describe('XChainExplorer#answerActionNotYetIndexed', function () {
    function actionDb(getMaxActionIndex) {
        return { pools: { RDOGE: {} }, getMaxActionIndex };
    }

    it('answers 404 ACTION_NOT_YET_INDEXED with the mark and a Retry-After above the mark', async function () {
        const explorer = makeFullExplorer(actionDb(sinon.stub().resolves(100n)));
        const res = mockRes();

        const answered = await explorer.answerActionNotYetIndexed({ path: '/rdoge/api/action/101' }, res);

        expect(answered).to.be.true;
        expect(res._status).to.equal(404);
        expect(res._headers['Retry-After']).to.equal('5');
        expect(JSON.parse(res._body)).to.deep.equal({
            error: 'This action has not been indexed yet.',
            code: 'ACTION_NOT_YET_INDEXED',
            indexed_through: '100'
        });
    });

    it('compares past 2^53 exactly', async function () {
        const explorer = makeFullExplorer(actionDb(sinon.stub().resolves(9007199254740993n)));
        const res = mockRes();
        expect(await explorer.answerActionNotYetIndexed({ path: '/RDOGE/api/action/9007199254740993' }, res)).to.be.false;
        expect(await explorer.answerActionNotYetIndexed({ path: '/RDOGE/api/action/9007199254740994' }, res)).to.be.true;
    });

    it('falls through at or below the mark, on a read failure, and off the action route', async function () {
        const res = mockRes();
        expect(await makeFullExplorer(actionDb(sinon.stub().resolves(100n)))
            .answerActionNotYetIndexed({ path: '/RDOGE/api/action/100' }, res)).to.be.false;
        expect(await makeFullExplorer(actionDb(sinon.stub().rejects(new Error('pool gone'))))
            .answerActionNotYetIndexed({ path: '/RDOGE/api/action/101' }, res)).to.be.false;
        const offRoute = sinon.stub().resolves(0n);
        expect(await makeFullExplorer(actionDb(offRoute))
            .answerActionNotYetIndexed({ path: '/RDOGE/api/block/101' }, res)).to.be.false;
        expect(offRoute.called).to.be.false;
        expect(res._body).to.equal(null);
    });
});
