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
 *
 * XChain Explorer - when a dispenser that is closing closes, run against real
 * tables and compared with the indexer's own close pass.
 *
 * The indexer is the sibling checkout, found as in
 * test/unit/federation/federation_indexer_parity.test.js. Absent, that part
 * skips; XCHAIN_REQUIRE_SIBLINGS=1 turns the skip into a failure.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const { expect } = require('chai');
const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { openDispenserChain, TIP, TIP_TIME } = require('../../../../helpers/dispenser_chain_sqlite.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

const SIBLING_ROOT = process.env.XCHAIN_SIBLING_ROOT || path.join(__dirname, '..', '..', '..', '..', '..', '..');
const DELAY = 3600;
const BLOCK_SECONDS = 600;
const timeAt = (age) => TIP_TIME - (age * BLOCK_SECONDS);

let chain, db, statements;

function setup() {
    chain = openDispenserChain();
    chain.token('GOODS');
    const configInfo = createConfigInfoStub();
    db = new Database({ configInfo, util: new Utility(configInfo) });
    statements = [];
    db.resultCacheGeneration = async () => null;
    db.oracleMirrorSource = (config, table) => ({ table });
    db.attachActionDetailSupplements = async () => {};
    db.doQuery = async (config, sql, args) => {
        statements.push(sql);
        return chain.query(sql, args);
    };
}

async function listed(coin = 'BTC') {
    const [rows] = await db.getData(makeConfig({
        coin, data: { method: 'getDispensers', type: 'address', search: 'pay', query: { limit: '100' } }
    }));
    return new Map(rows.map((row) => [Number(row.action_index), row]));
}

// What the list and the dispenser's own page say about its closing.
async function closingOf(index, coin = 'BTC') {
    const { closing } = (await listed(coin)).get(index);
    const detail = await db.getActionData(makeConfig({ coin }), index);
    expect(detail.state.closing).to.deep.equal(closing);
    return closing;
}

describe('when a closing dispenser closes', function () {
    beforeEach(setup);

    it('counts an hour from the block of the cancel, and answers null for every other state', async () => {
        const closing = chain.dispenser();
        chain.lifecycle(closing, 'cancelling', { age: 2 });
        expect(await closingOf(closing)).to.deep.equal({ since: timeAt(2), closes_after: timeAt(2) + DELAY });
        for (const state of ['cancelled', 'expired', 'empty']) {
            const index = chain.dispenser();
            chain.lifecycle(index, 'cancelling', { age: 9 });
            chain.lifecycle(index, state, { age: 1 });
            expect(await closingOf(index), state).to.equal(null);
        }
        expect(await closingOf(chain.dispenser())).to.equal(null);
        expect(await closingOf(chain.dispenser({ verdict: 'invalid: GIVE_TICK', lifecycle: 'invalid' }))).to.equal(null);
    });

    it('gives every dispenser that one sweep closes its time', async () => {
        const swept = [chain.dispenser(), chain.dispenser()];
        const index = chain.lifecycle(swept[0], 'cancelling', { age: 3 });
        chain.lifecycle(swept[1], 'cancelling', { index });
        for (const dispenser of swept) expect((await closingOf(dispenser)).since).to.equal(timeAt(3));
    });

    it('counts the median of the 11 blocks before on testnet', async () => {
        const index = chain.dispenser();
        chain.lifecycle(index, 'cancelling', { age: 2 });
        expect(await closingOf(index, 'TBTC')).to.deep.equal({ since: timeAt(8), closes_after: timeAt(8) + DELAY });
        expect((await closingOf(index, 'RBTC')).since).to.equal(timeAt(2));
    });

    it('reads 2 and 60 closing dispensers in the same number of statements, and none for open ones', async () => {
        for (const [coin, more] of [['BTC', 1], ['TBTC', 2]]) {
            const counts = [];
            for (const [size, state] of [[2, 'open'], [2, 'cancelling'], [60, 'cancelling']]) {
                setup();
                for (let at = 0; at < size; at += 1) chain.lifecycle(chain.dispenser(), state, { age: at % 6 });
                const rows = [...(await listed(coin)).values()];
                expect(rows.filter(({ closing }) => closing !== null)).to.have.length(state === 'open' ? 0 : size);
                counts.push(statements.length);
            }
            const [open, two, sixty] = counts;
            expect(sixty, coin).to.equal(two);
            expect(two - open, coin).to.equal(more);
            expect(sixty, coin).to.be.at.most(25);
        }
    });
});

function loadIndexer() {
    const source = path.join(SIBLING_ROOT, 'xchain-indexer', 'src');
    const from = (file) => require(path.join(source, 'db', file));
    try {
        const [, delay] = fs.readFileSync(path.join(source, 'config.js'), 'utf8')
            .match(/config\['DISPENSER_CLOSE_DELAY'\] = (\d+);/);
        return {
            delay: Number(delay),
            readers: { ...from('blocks/index.js'), ...from('database/block_reads.js'), ...from('dispensers/index.js') }
        };
    } catch (error) {
        if (process.env.XCHAIN_REQUIRE_SIBLINGS === '1') throw error;
        return null;
    }
}

const INDEXER = loadIndexer();

// The indexer's own readers over the same tables.
function indexerOf(network, coin) {
    const read = async (sql, args) => chain.query(sql, args);
    return {
        ...INDEXER.readers, util: db.util,
        config: { NETWORK: network, COIN: coin, DISPENSER_CLOSE_DELAY: INDEXER.delay },
        _blockTimeCache: { block_index: null, block_time: null },
        doQuery: read,
        doQueryStrict: read
    };
}

// Block times as miners write them: fast, slow, and now and then before the block below.
const PACES = Object.freeze({ BTC: 600, LTC: 150, DOGE: 60 });
const jitter = (pace, block) => Math.round(pace * [1, 0.1, 2.7, -0.4, 1.3, 0.6, 3.1, 0.2][(block * 5) % 8]);

describe('the close pass of the indexer', function () {
    beforeEach(function () {
        if (!INDEXER) this.skip();
        setup();
    });

    for (const [name, pace] of Object.entries(PACES)) {
        for (const [network, coin] of [['mainnet', name], ['testnet', 'T' + name]]) {
            it(`closes with the first ${network} ${name} block after the time told here`, async () => {
                const height = { BTC: TIP, LTC: 5300000, DOGE: 68300000 }[name];
                chain.run('UPDATE blocks SET block_index = block_index + ?', height - TIP);
                chain.run('UPDATE actions SET block_index = block_index + ?', height - TIP);
                const index = chain.dispenser();
                const cancel = chain.lifecycle(index, 'cancelling', { age: 0 });
                for (const at of [index, cancel])
                    chain.run('UPDATE actions SET block_index = ? WHERE action_index = ?', height, at);
                const node = indexerOf(network, name);
                let time = TIP_TIME;
                let closed = null;
                let told = null;
                for (let block = height + 1; closed === null && block < height + 400; block += 1) {
                    const [answer] = Object.values(await db.getDispenserClosingBatch(makeConfig({ coin }),
                        [{ action_index: index, status: 'valid', current_status: 'cancelling' }]));
                    told ??= answer;
                    expect(answer).to.deep.equal(told);
                    time += jitter(pace, block);
                    chain.run('INSERT INTO blocks (block_index, block_time) VALUES (?, ?)', block, time);
                    const clock = await node.protocolTimeForStoredBlock(block);
                    const closes = (await node.findCancelledDispensers(clock, block)).includes(index);
                    expect(closes, `block ${block - height}`).to.equal(clock > told.closes_after);
                    if (closes) closed = block;
                }
                expect(closed).to.be.a('number');
            });
        }
    }

    it('still waits in a block exactly an hour after the cancel', async () => {
        const index = chain.dispenser();
        chain.lifecycle(index, 'cancelling', { age: 0 });
        const { closes_after: end } = await closingOf(index);
        const node = indexerOf('mainnet', 'BTC');
        expect(await node.findCancelledDispensers(end, TIP + 6)).to.deep.equal([]);
        expect(await node.findCancelledDispensers(end + 1, TIP + 6)).to.deep.equal([index]);
    });
});
