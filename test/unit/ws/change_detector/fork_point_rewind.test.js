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
 **********************************************************************
 * Unit tests for the fork-point rewind in src/ws/change_detector/coin.js
 */

'use strict';

const sinon = require('sinon');
const { expect } = require('chai');
const coinPass = require('../../../../src/ws/change_detector/coin.js');

function block(index, hash, actionCount = 0, identity = hash) {
    return { block_index: index, block_hash: hash, block_identity: identity, action_count: actionCount };
}

function action(actionIndex, blockIndex) {
    return { action_index: actionIndex, block_index: blockIndex };
}

function blocksWithFirstActions(blocks, rows) {
    return blocks.map((b) => {
        const indexes = rows.filter((a) => Number(a.block_index) === Number(b.block_index)).map((a) => BigInt(a.action_index));
        const first = indexes.length ? indexes.reduce((low, index) => index < low ? index : low) : null;
        return Object.assign({}, b, { first_action_index: first });
    });
}

function makeDetector(chain, actions) {
    const detector = Object.create(coinPass);
    detector.fetchLimit = 100;
    detector.emit = sinon.spy();
    detector.state = { BTC: { initialized: false } };
    detector.nextCursor = (rows, field, tip) =>
        rows && rows.length ? rows[rows.length - 1][field] : tip;
    detector.emitLifecycleEvents = async () => {};
    detector.emitEntityUpdates = async () => {};
    detector.emitAttestationEvents = async () => {};
    detector.checkBetLatches = async () => {};
    detector.checkXcallPhases = async () => {};
    detector.reorged = false;
    detector.db = {
        checkReorgAndInvalidate: async () => detector.reorged,
        getMaxBlockIndex: async () => chain.blocks[chain.blocks.length - 1].block_index,
        getMaxActionIndex: async () => BigInt(actions.rows[actions.rows.length - 1].action_index),
        getBlocksSince: async (config, since, limit) => blocksWithFirstActions(
            chain.blocks.filter((b) => b.block_index > since).slice(0, limit), actions.rows),
        getBlockHashesSince: async (config, since, limit) => chain.blocks
            .filter((b) => b.block_index > since).slice(0, limit)
            .map((b) => ({ block_index: b.block_index, block_hash: b.block_hash, block_identity: b.block_identity })),
        getActionsSince: async (config, since, limit) =>
            actions.rows.filter((a) => BigInt(a.action_index) > BigInt(since)).slice(0, limit),
        bumpReorgGeneration: sinon.spy()
    };
    return detector;
}

describe('change detector fork-point rewind', function () {
    it('re-emits same-height blocks and actions first seen at initialization', async function () {
        const chain = { blocks: [block(10, 'a', 1), block(11, 'b', 1)] };
        const actions = { rows: [action(5n, 10), action(6n, 11)] };
        const detector = makeDetector(chain, actions);

        await detector.checkCoin('BTC');
        chain.blocks = [block(10, 'a', 1), block(11, 'b', 1), block(12, 'c', 1)];
        actions.rows = [action(5n, 10), action(6n, 11), action(7n, 12)];
        await detector.checkCoin('BTC');
        detector.emit.resetHistory();

        chain.blocks = [block(10, 'a', 1), block(11, 'b2', 1), block(12, 'c2', 1)];
        actions.rows = [action(5n, 10), action(6n, 11), action(7n, 12)];
        detector.reorged = true;
        await detector.checkCoin('BTC');

        const blocks = detector.emit.getCalls().filter((c) => c.args[0] === 'block').map((c) => c.args[2].block_hash);
        expect(blocks).to.deep.equal(['b2', 'c2']);
        const replayed = detector.emit.getCalls().filter((c) => c.args[0] === 'action').map((c) => c.args[2].action_index);
        expect(replayed).to.deep.equal([6n, 7n]);
    });

    it('rewinds only to the lowest replaced height', async function () {
        const chain = { blocks: [block(10, 'a'), block(11, 'b'), block(12, 'c')] };
        const actions = { rows: [action(5n, 10), action(6n, 12)] };
        const detector = makeDetector(chain, actions);
        detector.state.BTC = { initialized: true, blockIndex: 12, actionIndex: 6n, closedBlock: 12, xcallBlock: 12,
            history: new Map([
                [10, { hash: 'a', firstAction: 5n }],
                [11, { hash: 'b', firstAction: null }],
                [12, { hash: 'c', firstAction: 6n }]
            ]) };

        chain.blocks = [block(10, 'a'), block(11, 'b'), block(12, 'c2')];
        detector.reorged = true;
        await detector.checkCoin('BTC');

        expect(detector.state.BTC.blockIndex).to.equal(12);
        const emitted = detector.emit.getCalls().filter((c) => c.args[0] === 'block').map((c) => c.args[2].block_hash);
        expect(emitted).to.deep.equal(['c2']);
        const replayed = detector.emit.getCalls().filter((c) => c.args[0] === 'action').map((c) => c.args[2].action_index);
        expect(replayed).to.deep.equal([6n]);
    });

    it('still clamps to a lower tip when nothing is remembered', async function () {
        const chain = { blocks: [block(8, 'x')] };
        const actions = { rows: [action(3n, 8)] };
        const detector = makeDetector(chain, actions);
        detector.state.BTC = { initialized: true, blockIndex: 12, actionIndex: 9n, closedBlock: 12, xcallBlock: 12 };

        detector.reorged = true;
        await detector.checkCoin('BTC');

        expect(detector.state.BTC.blockIndex).to.equal(8);
        expect(detector.state.BTC.actionIndex).to.equal(3n);
    });
});

// A grown chain whose tail is then replaced, with a db layer that reports the
// reorg exactly once, as checkReorgAndInvalidate does.
async function reorgAfterGrowth() {
    const chain = { blocks: [block(10, 'a', 1), block(11, 'b', 1)] };
    const actions = { rows: [action(5n, 10), action(6n, 11)] };
    const detector = makeDetector(chain, actions);
    await detector.checkCoin('BTC');
    chain.blocks = [block(10, 'a', 1), block(11, 'b', 1), block(12, 'c', 1)];
    actions.rows = [action(5n, 10), action(6n, 11), action(7n, 12)];
    await detector.checkCoin('BTC');
    detector.emit.resetHistory();

    chain.blocks = [block(10, 'a', 1), block(11, 'b2', 1), block(12, 'c2', 1)];
    const verdicts = [true];
    detector.db.checkReorgAndInvalidate = async () => verdicts.shift() || false;
    return { detector, chain, actions };
}

function failOnce(db, name) {
    const real = db[name];
    let failed = false;
    db[name] = async (...args) => {
        if (!failed) { failed = true; throw new Error('read failed'); }
        return real(...args);
    };
}

function emitted(detector) {
    const calls = detector.emit.getCalls();
    return {
        blocks:  calls.filter((c) => c.args[0] === 'block').map((c) => c.args[2].block_hash),
        actions: calls.filter((c) => c.args[0] === 'action').map((c) => c.args[2].action_index)
    };
}

describe('change detector reorg retry after a failed read', function () {
    it('keeps a one-shot reorg verdict when the fork-point read fails', async function () {
        const { detector } = await reorgAfterGrowth();
        failOnce(detector.db, 'getBlocksSince');

        await detector.checkCoin('BTC').then(() => { throw new Error('expected a rejection'); }, () => {});
        expect(emitted(detector).blocks).to.deep.equal([]);
        expect(detector.state.BTC.pendingReorg).to.equal(true);

        await detector.checkCoin('BTC');
        expect(emitted(detector)).to.deep.equal({ blocks: ['b2', 'c2'], actions: [6n, 7n] });
        expect(detector.state.BTC.pendingReorg).to.equal(false);
    });

    it('keeps a one-shot reorg verdict when the tip read fails', async function () {
        const { detector } = await reorgAfterGrowth();
        failOnce(detector.db, 'getMaxBlockIndex');

        await detector.checkCoin('BTC').then(() => { throw new Error('expected a rejection'); }, () => {});
        await detector.checkCoin('BTC');
        expect(emitted(detector)).to.deep.equal({ blocks: ['b2', 'c2'], actions: [6n, 7n] });
    });

    it('rewinds every cursor below a lower new tip after a failed poll', async function () {
        const { detector, chain, actions } = await reorgAfterGrowth();
        chain.blocks = [block(10, 'a', 1), block(11, 'b2', 1)];
        actions.rows = [action(5n, 10), action(6n, 11)];
        failOnce(detector.db, 'getMaxActionIndex');

        await detector.checkCoin('BTC').then(() => { throw new Error('expected a rejection'); }, () => {});
        await detector.checkCoin('BTC');
        const state = detector.state.BTC;
        expect(emitted(detector)).to.deep.equal({ blocks: ['b2'], actions: [6n] });
        expect(state.closedBlock).to.be.at.most(10);
        expect(state.xcallBlock).to.be.at.most(10);
        expect(state.pendingReorg).to.equal(false);
    });
});

describe('change detector startup history integrity', function () {
    it('rewinds seeded actions when the chain grows during the history read', async function () {
        const chain = { blocks: [block(10, 'a', 1)] };
        const actions = { rows: [action(10n, 10)] };
        const detector = makeDetector(chain, actions);
        const readBlocks = detector.db.getBlocksSince;
        let grew = false;
        detector.db.getBlocksSince = async (...args) => {
            if (!grew) {
                grew = true;
                chain.blocks.push(block(11, 'b', 1));
                actions.rows.push(action(11n, 11));
            }
            return readBlocks(...args);
        };

        await detector.checkCoin('BTC');
        await detector.checkCoin('BTC');
        detector.emit.resetHistory();
        chain.blocks = [block(10, 'a2', 1), block(11, 'b2', 1)];
        detector.reorged = true;
        await detector.checkCoin('BTC');

        const rollback = detector.emit.getCalls().find((c) => c.args[0] === 'reorg');
        expect(rollback.args[2].first_invalid_action_index).to.equal('10');
        expect(emitted(detector).actions).to.deep.equal([10n, 11n]);
    });

    it('keeps retained first actions when a block arrives during a full history seed', async function () {
        const chain = { blocks: Array.from({ length: 300 }, (_, i) => block(i + 1, 'h' + (i + 1), 1)) };
        const actions = { rows: Array.from({ length: 300 }, (_, i) => action(BigInt(i + 1), i + 1)) };
        const detector = makeDetector(chain, actions);
        const readBlocks = detector.db.getBlocksSince;
        let grew = false;
        detector.db.getBlocksSince = async (...args) => {
            if (!grew) {
                grew = true;
                chain.blocks.push(block(301, 'h301', 1));
                actions.rows.push(action(301n, 301));
            }
            return readBlocks(...args);
        };

        await detector.checkCoin('BTC');
        expect(detector.state.BTC.initialized).to.equal(true);
        expect(detector.state.BTC.history.get(300).firstAction).to.equal(300n);
        expect(detector.state.BTC.history.get(301).firstAction).to.equal(301n);
        await detector.checkCoin('BTC');
        detector.emit.resetHistory();

        chain.blocks[299] = block(300, 'h300b', 1);
        chain.blocks[300] = block(301, 'h301b', 1);
        detector.reorged = true;
        await detector.checkCoin('BTC');

        const rollback = detector.emit.getCalls().find((c) => c.args[0] === 'reorg');
        expect(rollback.args[2].first_invalid_action_index).to.equal('300');
        expect(emitted(detector).actions).to.deep.equal([300n, 301n]);
    });
});

function registerPrivateIdentityTest() {
    it('rewinds when only the private transaction fingerprint changes', async function () {
        const chain = { blocks: [block(10, 'a', 1, 'identity-a')] };
        const actions = { rows: [action(5n, 10)] };
        const detector = makeDetector(chain, actions);
        await detector.checkCoin('BTC');

        chain.blocks.push(block(11, 'same-ledger', 1, 'identity-old'));
        actions.rows.push(action(6n, 11));
        await detector.checkCoin('BTC');
        detector.emit.resetHistory();

        chain.blocks[1] = block(11, 'same-ledger', 1, 'identity-new');
        await detector.checkCoin('BTC');

        expect(detector.emit.calledWithMatch('reorg', 'BTC')).to.equal(true);
        expect(emitted(detector)).to.deep.equal({ blocks: ['same-ledger'], actions: [6n] });
        expect(detector.state.BTC.history.get(11).hash).to.equal('identity-new');
        expect(detector.db.bumpReorgGeneration.calledOnceWithExactly('BTC')).to.equal(true);
    });
}

describe('change detector sent-block identity check', function () {
    registerPrivateIdentityTest();

    it('rewinds a block delivered beyond the earlier reorg probe when it is replaced', async function () {
        const chain = { blocks: [block(10, 'a', 1)] };
        const actions = { rows: [action(5n, 10)] };
        const detector = makeDetector(chain, actions);
        await detector.checkCoin('BTC');

        let grew = false;
        detector.db.checkReorgAndInvalidate = async () => {
            if (!grew) {
                grew = true;
                chain.blocks.push(block(11, 'b', 1));
                actions.rows.push(action(6n, 11));
            }
            return false;
        };
        await detector.checkCoin('BTC');
        expect(emitted(detector)).to.deep.equal({ blocks: ['b'], actions: [6n] });

        detector.emit.resetHistory();
        detector.db.checkReorgAndInvalidate = async () => false;
        chain.blocks[1] = block(11, 'b2', 1);
        await detector.checkCoin('BTC');
        const reorg = detector.emit.getCalls().find((call) => call.args[0] === 'reorg');
        expect(reorg.args[2].fork_block_index).to.equal('11');
        expect(emitted(detector)).to.deep.equal({ blocks: ['b2'], actions: [6n] });
        expect(detector.state.BTC.history.get(11).hash).to.equal('b2');
        expect(detector.db.bumpReorgGeneration.calledOnceWithExactly('BTC')).to.equal(true);

        detector.emit.resetHistory();
        await detector.checkCoin('BTC');
        expect(detector.emit.called).to.equal(false);
    });

    it('rewinds when the last delivered block vanishes', async function () {
        const chain = { blocks: [block(10, 'a', 1), block(11, 'b', 1)] };
        const actions = { rows: [action(5n, 10), action(6n, 11)] };
        const detector = makeDetector(chain, actions);
        await detector.checkCoin('BTC');
        chain.blocks = [block(10, 'a', 1)];
        actions.rows = [action(5n, 10)];
        await detector.checkCoin('BTC');
        expect(detector.emit.calledWithMatch('reorg', 'BTC')).to.equal(true);
        expect(detector.state.BTC.blockIndex).to.equal(10);
        expect(detector.db.bumpReorgGeneration.calledOnceWithExactly('BTC')).to.equal(true);
    });

    it('does not call a null remembered hash a replacement while its row remains', async function () {
        const chain = { blocks: [block(10, null, 1)] };
        const actions = { rows: [action(5n, 10)] };
        const detector = makeDetector(chain, actions);
        await detector.checkCoin('BTC');
        detector.emit.resetHistory();
        await detector.checkCoin('BTC');
        expect(detector.emit.calledWithMatch('reorg', 'BTC')).to.equal(false);
        expect(detector.db.bumpReorgGeneration.called).to.equal(false);
    });
});

describe('change detector startup history integrity', function () {
    it('retries a history seed that failed before recording first actions', async function () {
        const chain = { blocks: [block(10, 'a', 1)] };
        const actions = { rows: [action(10n, 10)] };
        const detector = makeDetector(chain, actions);
        failOnce(detector.db, 'getBlocksSince');

        await detector.checkCoin('BTC').then(() => { throw new Error('expected a rejection'); }, () => {});
        expect(detector.state.BTC.initialized).to.not.equal(true);
        await detector.checkCoin('BTC');
        expect(detector.state.BTC.initialized).to.equal(true);
        expect(detector.state.BTC.history.get(10).firstAction).to.equal(10n);

        detector.emit.resetHistory();
        chain.blocks = [block(10, 'a2', 1)];
        detector.reorged = true;
        await detector.checkCoin('BTC');
        expect(emitted(detector).actions).to.deep.equal([10n]);
    });

    it('seeds on the replacement chain when a reorg lands between a failed seed and its retry', async function () {
        const chain = { blocks: [block(10, 'a', 1)] };
        const actions = { rows: [action(10n, 10)] };
        const detector = makeDetector(chain, actions);
        failOnce(detector.db, 'getBlocksSince');

        await detector.checkCoin('BTC').then(() => { throw new Error('expected a rejection'); }, () => {});
        chain.blocks = [block(10, 'a2', 1)];
        detector.reorged = true;
        await detector.checkCoin('BTC');

        const state = detector.state.BTC;
        expect(state.initialized).to.equal(true);
        expect(state.pendingReorg).to.equal(false);
        expect(state.history.get(10)).to.deep.equal({ hash: 'a2', firstAction: 10n });
        expect(emitted(detector)).to.deep.equal({ blocks: [], actions: [] });

        detector.emit.resetHistory();
        chain.blocks = [block(10, 'a3', 1)];
        await detector.checkCoin('BTC');
        expect(emitted(detector).actions).to.deep.equal([10n]);
    });
});
