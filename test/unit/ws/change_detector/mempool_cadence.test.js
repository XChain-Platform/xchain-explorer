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
const sinon = require('sinon');
const ChangeDetector = require('../../../../src/ws/change_detector.js');

function row(index) {
    return {
        tx_hash: String(index).padStart(64, '0'),
        source: 'source',
        data: 'MINT|0|TICK|1',
        first_seen: 1
    };
}

function mempoolDb(rows) {
    const db = {
        rows,
        getDecoderMempoolRows: sinon.stub(),
        decodeMempoolRow: value => Object.assign({}, value, { action: 'MINT' })
    };
    db.getDecoderMempoolFeed = sinon.spy(async () => ({ rows: db.rows }));
    return db;
}

function startMempoolOnly(db, interval) {
    const detector = new ChangeDetector({
        db,
        pollInterval: 60000,
        mempoolPollInterval: interval
    });
    sinon.stub(detector, 'poll').resolves();
    detector.start(['BTC']);
    return detector;
}

function startCoins(db, coins, interval) {
    const detector = new ChangeDetector({
        db,
        pollInterval: 60000,
        mempoolPollInterval: interval
    });
    sinon.stub(detector, 'poll').resolves();
    detector.start(coins);
    return detector;
}

describe('ChangeDetector mempool cadence', function () {
    let clock;

    beforeEach(function () {
        clock = sinon.useFakeTimers({ now: 100000 });
    });

    afterEach(function () {
        sinon.restore();
    });

    it('emits a row within one second of its landing with defaults', async function () {
        const db = mempoolDb([]);
        const detector = startMempoolOnly(db, undefined);
        const emitted = [];
        detector.on('mempool_action', () => emitted.push(Date.now()));
        await clock.tickAsync(0);

        const landedAt = Date.now();
        db.rows = [row(1)];
        await clock.tickAsync(999);
        expect(emitted).to.deep.equal([]);
        await clock.tickAsync(1);

        expect(emitted[0] - landedAt).to.equal(1000);
        await detector.stop();
        expect(detector.mempoolTimer).to.equal(null);
    });

    it('drops timer ticks while a coin pass is still running', async function () {
        let release;
        const db = mempoolDb([]);
        db.getDecoderMempoolFeed = sinon.stub();
        db.getDecoderMempoolFeed.onFirstCall().returns(new Promise(resolve => { release = resolve; }));
        db.getDecoderMempoolFeed.onSecondCall().resolves({ rows: [] });
        const detector = startMempoolOnly(db, 1000);
        await clock.tickAsync(0);

        await clock.tickAsync(3000);
        expect(db.getDecoderMempoolFeed.callCount).to.equal(1);
        release({ rows: [] });
        await clock.tickAsync(0);
        await clock.tickAsync(1000);
        expect(db.getDecoderMempoolFeed.callCount).to.equal(2);
        await detector.stop();
    });
});

describe('ChangeDetector per-coin mempool cadence', function () {
    let clock;

    beforeEach(function () {
        clock = sinon.useFakeTimers({ now: 100000 });
    });

    afterEach(function () {
        sinon.restore();
    });

    it('keeps BTC on cadence while another coin read hangs', async function () {
        const db = mempoolDb([]);
        db.getDecoderMempoolFeed = sinon.stub();
        db.getDecoderMempoolFeed.withArgs({ coin: 'LTC' }).returns(new Promise(() => {}));
        db.getDecoderMempoolFeed.withArgs({ coin: 'BTC' }).callsFake(async () => ({ rows: db.rows }));
        const detector = startCoins(db, ['LTC', 'BTC'], 1000);
        const emitted = [];
        detector.on('mempool_action', (coin) => emitted.push({ coin, at: Date.now() }));
        await clock.tickAsync(0);

        const landedAt = Date.now();
        db.rows = [row(1)];
        await clock.tickAsync(1000);

        expect(emitted).to.deep.equal([{ coin: 'BTC', at: landedAt + 1000 }]);
        expect(db.getDecoderMempoolFeed.withArgs({ coin: 'LTC' }).callCount).to.equal(1);
        expect(db.getDecoderMempoolFeed.withArgs({ coin: 'BTC' }).callCount).to.equal(2);
    });

    it('uses one bulk read per tick for small and large snapshots', async function () {
        for (const size of [2, 200]) {
            const db = mempoolDb(Array.from({ length: size }, (_, index) => row(index + 1)));
            const detector = new ChangeDetector({ db });
            detector.trackCoin('BTC');
            await detector.checkMempoolForCoin('BTC');
            expect(db.getDecoderMempoolFeed.callCount, String(size)).to.equal(1);
            expect(db.getDecoderMempoolFeed.firstCall.args[2]).to.deep.equal({ refresh: true });
        }
    });
});
