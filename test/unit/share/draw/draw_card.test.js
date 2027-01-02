/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 *
 * XChain Explorer - link card pictures: checking a stranger's picture
 *
 * Link card pictures: drawCard as the server calls it, with its worker.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const http = require('http');
const path = require('path');
const { monitorEventLoopDelay } = require('perf_hooks');
const { createDrawer } = require('../../../../src/share/draw_card');
const { decodePicture } = require('../../../../src/share/draw/decode');
const { inspectPicture } = require('../../../../src/share/draw/inspect');
const { countersOn, itMeasures, itAlsoMeasures } = require('../../../helpers/coverage_counters.js');
const { png, jpeg, webp, gif } = require('./support/pictures');

const stuck = path.join(__dirname, 'support', 'stuck_worker.js');
const card = (more) => ({
    kind: 'token', number: '1', coin: 'BTC', network: 'mainnet', chainName: 'Bitcoin', title: 'XCHAINISHERE', description: 'It is time',
    facts: [{ label: 'Supply', value: '21' }, { label: 'Max supply', value: '21', lock: true }], status: null, picture: null, tags: {}, ...more,
});
const green = () => [20, 220, 20, 255];
const isCard = ({ bytes, type }) => {
    assert.strictEqual(type, 'image/jpeg');
    assert.ok(Buffer.isBuffer(bytes) && bytes.length < 300_000 && bytes.length > 10_000);
    const { width, height } = inspectPicture(bytes);
    assert.deepStrictEqual([width, height], [1200, 630]);
};
const pixelOf = (bytes, x, y) => {
    const all = decodePicture(bytes, { width: 1200, height: 630 });
    return [...all.data.slice((y * 1200 + x) * 4, (y * 1200 + x) * 4 + 3)];
};

const open = [];
const drawer = (options) => { const made = createDrawer(options); open.push(made); return made; };
const closeDrawers = async () => { await Promise.all(open.splice(0).map((one) => one.close())); };

describe('share/draw_card', function () {
    this.timeout(60000);
    afterEach(closeDrawers);

    it('draws all four kinds as a JPEG of 1200 by 630 under 300 KB', async () => {
        const { drawCard } = drawer();
        for (const kind of ['token', 'address', 'action', 'tx']) isCard(await drawCard(card({ kind })));
    });

    it('shows a picture of each type', async () => {
        const { drawCard } = drawer();
        for (const bytes of [png(50, 50, green), jpeg(50, 50, green), webp(50, 50, green), gif(50, 50, [1, 0])]) {
            const done = await drawCard(card({ picture: bytes }));
            isCard(done);
            assert.strictEqual(done.picture, 'drawn');
            const [r, g, b] = pixelOf(done.bytes, 1000, 315);
            assert.ok(g > 180 && r < 60 && b < 60, `${r},${g},${b}`);
        }
    });

    it('draws the card without a picture it cannot use, and says why', async () => {
        const { drawCard } = drawer();
        const cut = png(300, 300, (x, y) => [x % 255, y % 255, (x * y) % 255, 255]).subarray(0, 300);
        const wanted = [[Buffer.from('<svg/>        '), 'unknown-type'], [Buffer.alloc(6e6, 1), 'too-many-bytes'], [cut, 'cannot-be-read'], [null, 'none'], ['text', 'none']];
        for (const [bytes, reason] of wanted) {
            const done = await drawCard(card({ picture: bytes, pictureType: 'image/png' }));
            isCard(done);
            assert.strictEqual(done.picture, reason);
        }
    });

    it('opens no connection for addresses in names, texts and pictures', async () => {
        let calls = 0;
        const server = http.createServer((_, answer) => { calls += 1; answer.end(); });
        await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
        const address = `http://127.0.0.1:${server.address().port}/x.png`;
        const evil = `"><image href="${address}" xlink:href="${address}"/><style>@import "${address}";</style>`;
        const { drawCard } = drawer();
        isCard(await drawCard(card({ title: evil, description: evil, status: evil, chainName: evil, facts: [{ label: evil, value: evil }], picture: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><image href="${address}"/></svg>`) })));
        await new Promise((resolve) => { server.close(resolve); });
        assert.strictEqual(calls, 0);
    });

    it('accepts a card with missing or wrong values', async () => {
        const { drawCard } = drawer();
        isCard(await drawCard({}));
        isCard(await drawCard({ kind: 5, title: { a: 1 }, facts: [null, 'x', { label: null, value: () => 1 }], picture: {} }));
        await assert.rejects(drawCard(null), { code: 'SHARE_DRAW_FAILED' });
    });
});

describe('share/draw_card', function () {
    this.timeout(60000);
    afterEach(closeDrawers);

    it('survives an endless chain of joined letters, which stops the drawing library', async () => {
        const chain = '\u092e\u094d'.repeat(200);
        isCard(await drawer().drawCard(card({ title: chain, description: chain, facts: [{ label: chain, value: chain }] })));
    });

    itAlsoMeasures('ends a stuck drawing and draws the next card with a new worker', async () => {
        const one = drawer({ worker: stuck, drawMs: 400 });
        const started = Date.now();
        const first = assert.rejects(one.drawCard(card({ title: 'hang' })), { code: 'SHARE_DRAW_TIMEOUT' });
        const second = one.drawCard(card({ title: 'fine' }));
        await first;
        if (!countersOn) assert.ok(Date.now() - started < 2000);
        assert.strictEqual((await second).bytes.toString(), 'fine');
    });

    it('answers with an error when the worker dies, and goes on', async () => {
        const one = drawer({ worker: stuck });
        for (const title of ['die', 'throw', 'fail']) await assert.rejects(one.drawCard(card({ title })), { code: 'SHARE_DRAW_FAILED' });
        assert.strictEqual((await one.drawCard(card({ title: 'fine' }))).bytes.toString(), 'fine');
    });

    it('draws one at a time in order, and refuses when the short queue is full', async () => {
        const one = drawer({ worker: stuck, maxWaiting: 2 });
        const order = [];
        const jobs = ['slow1', 'slow2', 'slow3'].map((title) => one.drawCard(card({ title })).then((done) => order.push(done.bytes.toString())));
        await assert.rejects(one.drawCard(card()), { code: 'SHARE_DRAW_BUSY' });
        await Promise.all(jobs);
        assert.deepStrictEqual(order, ['slow1:1', 'slow2:1', 'slow3:1']);
    });
});

describe('share/draw_card', function () {
    this.timeout(60000);
    afterEach(closeDrawers);

    it('lets a card wait only so long', async () => {
        const one = drawer({ worker: stuck, drawMs: 600, waitMs: 100 });
        const first = assert.rejects(one.drawCard(card({ title: 'hang' })), { code: 'SHARE_DRAW_TIMEOUT' });
        await assert.rejects(one.drawCard(card({ title: 'fine' })), { code: 'SHARE_DRAW_BUSY' });
        await first;
    });

    it('leaves the caller\'s picture as it was', async () => {
        const bytes = png(50, 50, green);
        const before = Buffer.from(bytes);
        await drawer().drawCard(card({ picture: bytes }));
        assert.ok(bytes.equals(before));
    });

    itMeasures('keeps the main thread free while it draws', async () => {
        const { drawCard } = drawer();
        const bytes = jpeg(2000, 2000, (x, y) => [x % 255, y % 255, (x ^ y) % 255, 255]);
        await drawCard(card());
        const delay = monitorEventLoopDelay({ resolution: 5 });
        delay.enable();
        for (let i = 0; i < 5; i += 1) await drawCard(card({ picture: bytes }));
        delay.disable();
        assert.ok(delay.percentile(99) / 1e6 < 100, `99 % of turns under ${delay.percentile(99) / 1e6} ms`);
    });
});
