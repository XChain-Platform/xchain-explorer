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
const Utility = require('../../../../src/lib/utility.js');
const { methods } = require('../../../../src/explorer/address_history.js');
const summaries = require('../../../../src/db/readers/action_detail_io/batches.js');
const history = require('../../../../src/db/readers/action_detail_io/history.js');
const { createConfigInfoStub } = require('../../../fixtures/mock-config.js');

const util = new Utility(createConfigInfoStub());
const SENDER = '1Sender';
const FIRST = '13Hnm';
const MINE = '19W1';
const OTHER = '1Other';

// The action as the detail reader hands it over: leg 0 belongs to FIRST.
function sendInfo(recipients, more = {}){
    return {
        action: 'SEND', source: SENDER, status: 'valid',
        sends: [{ tick: 'XCHAIN', amount: '2086.40146661', destination: FIRST }],
        counts: { sends: recipients }, totals: { sends: [{ tick: 'XCHAIN', amount: '786882.66194255' }] },
        ...more
    };
}

const credit = (action_index, address, amount, tick = 'XCHAIN') =>
    ({ action_index, address, tick, decimals: 8, direction: 1, amount });
const debit = (action_index) => ({ action_index, address: SENDER, tick: 'XCHAIN', decimals: 8, direction: -1, amount: '786882.66194255' });

// A db whose every statement is counted; the summary reader is the real one.
function fakeDb({ indexes, ledger, info }){
    const statements = [];
    const rowsFor = () => indexes.map((action_index) => ({ action_index, action: info(action_index).action }));
    return {
        util, statements,
        projectActionSummary: summaries.projectActionSummary,
        getActionSummaryData: summaries.getActionSummaryData,
        async getActionDataBatch(){ statements.push('details'); return new Map(indexes.map((i) => [i, info(i)])); },
        async getAddressHistoryPage(config, addresses){
            statements.push('page');
            return indexes.map((action_index) => ({ action_index, addresses: [...addresses] }));
        },
        async getAddressHistoryRows(){ statements.push('rows'); return rowsFor(); },
        async getAddressHistoryEffects(config, wanted, addresses){
            statements.push('ledger');
            return ledger.filter((row) => wanted.includes(row.action_index) && addresses.includes(row.address));
        },
        // The own-leg read, answering as its SQL does: valid legs of the listed actions.
        async getOwnLegs(config, sendIndexes, airdropIndexes, addresses){
            statements.push('legs');
            const wanted = [...sendIndexes, ...airdropIndexes];
            return ledger.filter((row) => row.direction > 0 && wanted.includes(row.action_index)
                && addresses.some((a) => a.toLowerCase() === row.address.toLowerCase()));
        },
        async getAddressId(){ return 7; },
        async doQuery(){ statements.push('feed'); return rowsFor(); }
    };
}

async function batch(setup, addresses, include = ['details', 'status']){
    const db = fakeDb(setup);
    const body = await methods.readAddressHistory.call({ db, util }, { coin: 'BTC', data: {} }, addresses,
        { limit: 100, before: null, since: null, until: null, include });
    return { db, actions: body.actions };
}

async function feed(setup, search, type = 'address'){
    const db = fakeDb(setup);
    const config = { coin: 'BTC', data: { type, search, query: { total: 500 }, offset: false,
        sql: { limit: 100, order: 'DESC', where: { data: '1=1' } } } };
    const [rows] = await history.getHistoryData.call(db, config);
    return { db, rows };
}

const one = (ledger, info = () => sendInfo(1526)) => ({ indexes: [150614], ledger, info });
const paid = [credit(150614, MINE, '1963.67196858'), credit(150614, FIRST, '2086.40146661'), debit(150614)];
const LEG0 = { tick: 'XCHAIN', amount: '2086.40146661', destination: FIRST };
const MARKS = { leg_count: 1526, leg_total: '786882.66194255', mixed_tokens: false };
// What JSON.stringify sends: an undefined field is not in the body.
const sent = (details) => JSON.parse(JSON.stringify(details));

// The same expectations for both routes that answer one address's history.
function recipientCases(read){
    it('states what this address got and its own destination', async function () {
        expect(sent(await read(one(paid), MINE))).to.deep.equal(
            { ...MARKS, tick: 'XCHAIN', amount: '1963.67196858', destination: MINE });
    });

    it('leaves the sender as before', async function () {
        expect(sent(await read(one(paid), SENDER))).to.deep.equal({ ...MARKS, ...LEG0 });
    });

    it('sums one token and names the first own leg of two tokens', async function () {
        const ledger = [credit(150614, MINE, '7', 'PEPE'), credit(150614, MINE, '5'), credit(150614, MINE, '2', 'PEPE'), debit(150614)];
        expect(sent(await read(one(ledger), MINE))).to.deep.equal(
            { ...MARKS, tick: 'PEPE', amount: '9', destination: MINE });
    });

    it('never states another address amount when nothing was credited', async function () {
        expect(sent(await read(one([debit(150614)]), MINE))).to.deep.equal(
            { ...MARKS, tick: 'XCHAIN' });
    });
}

describe('an address reads its own leg of a send to several', function () {
    describe('batch history', function () {
        recipientCases(async (setup, address) => (await batch(setup, [address])).actions[0].details);
    });
    describe('address feed', function () {
        recipientCases(async (setup, address) => (await feed(setup, address)).rows[0].details);
    });

    it('leaves a single send and the global feed as before', async function () {
        const single = () => sendInfo(1, { totals: undefined });
        const { actions } = await batch(one(paid, single), [MINE]);
        expect(sent(actions[0].details)).to.deep.equal(LEG0);
        const global = await feed(one(paid), 'null', 'recent');
        expect(sent(global.rows[0].details)).to.deep.equal({ ...MARKS, ...LEG0 });
        expect(global.db.statements).to.not.include('legs');
    });

    it('compares addresses exactly, bech32 without case', async function () {
        const bech = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
        const info = () => sendInfo(2, { source: bech });
        const paidBech = [credit(150614, MINE, '4')];
        expect(sent((await batch(one(paidBech, info), [bech.toUpperCase()])).actions[0].details)).to.include(LEG0);
        const other = await batch(one(paidBech, () => sendInfo(2, { source: MINE.toLowerCase() })), [MINE]);
        expect(other.actions[0].details.amount).to.equal('4');
    });

    it('reads no leg when only status is asked for', async function () {
        const { actions, db } = await batch(one([...paid, credit(150614, OTHER, '3')]), [MINE, OTHER], ['status']);
        expect(actions.map((a) => a.addresses)).to.deep.equal([[MINE, OTHER]]);
        expect(db.statements).to.not.include('legs');
    });

    it('reads the same number of times at 2 and 100 rows, however many recipients', async function () {
        const seen = [];
        for(const [size, recipients] of [[2, 2], [100, 8249]]){
            const indexes = Array.from({ length: size }, (_, i) => size - i);
            const setup = { indexes, ledger: indexes.map((i) => credit(i, MINE, '1')), info: () => sendInfo(recipients) };
            const merged = await batch(setup, [MINE]);
            const single = await feed(setup, MINE);
            const own = await feed(setup, SENDER);
            expect(merged.actions.every((a) => a.details.amount === '1')).to.equal(true);
            expect(single.rows.every((row) => row.details.amount === '1')).to.equal(true);
            seen.push([merged.db.statements, single.db.statements, own.db.statements]);
        }
        expect(seen[0]).to.deep.equal(seen[1]);
        expect(seen[0]).to.deep.equal([['page', 'rows', 'ledger', 'details', 'legs'], ['feed', 'feed', 'details', 'legs'], ['feed', 'feed', 'details']]);
    });
});

describe('several addresses asked at once read one row per send', function () {
    it('keeps the row as it was when any asked address sent it', async function () {
        const ledger = [...paid, credit(150614, OTHER, '3')];
        const { actions, db } = await batch(one(ledger), [MINE, SENDER, OTHER]);
        expect(actions.map((a) => a.addresses)).to.deep.equal([[MINE, SENDER, OTHER]]);
        expect(sent(actions[0].details)).to.deep.equal({ ...MARKS, ...LEG0 });
        expect(db.statements).to.not.include('legs');
    });

    it('leaves an own send that pays a second address of the wallet as sent', async function () {
        const ledger = [debit(150614), credit(150614, OTHER, '50')];
        const { actions } = await batch(one(ledger), [OTHER, SENDER]);
        expect(actions).to.have.length(1);
        expect(sent(actions[0].details)).to.deep.equal({ ...MARKS, ...LEG0 });
        expect(actions[0].effects.map((e) => e.net_whole)).to.include('-786882.66194255');
    });

    it('sums two asked recipients into one row, naming the first of them', async function () {
        const ledger = [credit(150614, OTHER, '515'), credit(150614, MINE, '90'), debit(150614)];
        const { actions } = await batch(one(ledger), [MINE, OTHER]);
        expect(actions.map((a) => a.addresses)).to.deep.equal([[MINE, OTHER]]);
        expect(sent(actions[0].details)).to.deep.equal({ ...MARKS, tick: 'XCHAIN', amount: '605', destination: OTHER });
    });

    it('states only the first leg token when two asked recipients got different ones', async function () {
        const ledger = [credit(150614, OTHER, '7', 'PEPE'), credit(150614, MINE, '90'), debit(150614)];
        const { actions } = await batch(one(ledger), [MINE, OTHER]);
        expect(sent(actions[0].details)).to.deep.equal({ ...MARKS, tick: 'PEPE', amount: '7', destination: OTHER });
    });
});

describe('own-leg figures are the net amount the address got', function () {
    it('writes a sum of very small amounts as a plain decimal', async function () {
        const ledger = [credit(150614, MINE, '0.00000001'), credit(150614, MINE, '0.00000001')];
        expect((await batch(one(ledger), [MINE])).actions[0].details.amount).to.equal('0.00000002');
    });

    it('takes the fee donation out of an airdrop credit', async function () {
        const airdrop = () => ({ action: 'AIRDROP', source: SENDER, tick: 'XCHAIN', amount: '10', status: 'valid',
            airdrops: [{ tick: 'XCHAIN', amount: '10' }, { tick: 'XCHAIN', amount: '25' }] });
        const read = async (amount) => (await batch(one([{ ...credit(150614, MINE, amount), fee: '2' }], airdrop), [MINE])).actions[0].details;
        expect(await read('12')).to.include({ amount: '10', destination: MINE });
        expect(await read('2')).to.not.have.any.keys('amount', 'destination');
    });

    it('writes the total of very small legs as a plain decimal', async function () {
        const tiny = () => sendInfo(2, { totals: undefined,
            sends: [1, 2].map(() => ({ tick: 'XCHAIN', amount: '0.00000001', destination: FIRST })) });
        const { actions } = await batch(one(paid, tiny), [MINE]);
        expect(actions[0].details.leg_total).to.equal('0.00000002');
    });

    it('reads a bech32 recipient asked for in upper case', async function () {
        const bech = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq';
        const { actions } = await batch(one([credit(150614, bech, '4')]), [bech.toUpperCase()]);
        expect(actions[0].details).to.include({ amount: '4', destination: bech });
    });

    it('restates a many-leg airdrop from the ledger', async function () {
        const airdrop = () => ({ action: 'AIRDROP', source: SENDER, tick: 'XCHAIN', amount: '10', status: 'valid',
            airdrops: [{ tick: 'XCHAIN', amount: '10' }, { tick: 'XCHAIN', amount: '25' }] });
        const { actions } = await batch(one([credit(150614, MINE, '25')], airdrop), [MINE]);
        expect(actions[0].details).to.include({ amount: '25', destination: MINE, leg_total: '35' });
    });
});
