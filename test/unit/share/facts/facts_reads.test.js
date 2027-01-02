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
 *
 * The cards of addresses, actions and transactions read the real table
 * definitions with a small, fixed number of statements.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const fixture = require('./support/facts_fixture.js');
const address = require('../../../../src/share/facts/address.js');
const action = require('../../../../src/share/facts/action.js');
const tx = require('../../../../src/share/facts/tx.js');
const Utility = require('../../../../src/lib/utility.js');
const actionDetail = require('../../../../src/action-detail');

const { SOURCE, HASH, insert, addTransaction, addAction, createHost } = fixture;
const MAX_READS = 3;

function recipient(sqlite, id){
    insert(sqlite, 'index_addresses', { id, address: `recipient${id}`, block_index: 1 });
}

let sqlite, host, statements;

function useTables(){
    beforeEach(function () {
        sqlite = fixture.openIndexerTables(this, fixture.TABLES);
        fixture.seedBase(sqlite);
        ({ host, statements } = createHost(sqlite));
    });
}

async function counted(read){
    statements.length = 0;
    const card = await read();
    return { card, reads: statements.length };
}

describe('share facts: reads', function () {
    useTables();

    it('address: the balance first, then tokens held and issued, in one read for 1 and for 3000 tokens', async function () {
        insert(sqlite, 'tokens', { tick_id: 1, owner_id: 99 });
        insert(sqlite, 'balances', { address_id: 1, tick_id: 1, amount: '1234567.50000000' });
        const small = await counted(() => address.read(host, 'BTC', SOURCE));
        assert.deepStrictEqual(small.card.facts, [
            { label: 'XCHAIN balance', value: '1,234,567.5 XCHAIN' },
            { label: 'Tokens held', value: '1' },
            { label: 'Tokens issued', value: '0' }
        ]);
        assert.strictEqual(small.card.description, 'This address holds 1,234,567.5 XCHAIN.');
        for(let id = 10; id < 3009; id++){
            insert(sqlite, 'tokens', { tick_id: id, owner_id: 1 });
            insert(sqlite, 'balances', { address_id: 1, tick_id: id, amount: '1' });
        }
        const large = await counted(() => address.read(host, 'BTC', SOURCE));
        assert.strictEqual(large.card.description,
            'This address holds 1,234,567.5 XCHAIN and 2,999 other tokens. It is the issuer of 2,999 tokens.');
        assert.deepStrictEqual([small.reads, large.reads], [1, 1]);
    });

    it('address: an unused, a malformed and a case-changed address have no card', async function () {
        assert.strictEqual(await address.read(host, 'BTC', '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'), null);
        assert.strictEqual(await address.read(host, 'BTC', 'nonsense'), null);
        assert.strictEqual(await address.read(host, 'NOPE', SOURCE), null);
        assert.ok(address.ADDRESS_FACTS_SQL.includes('COLLATE utf8_bin'));
    });

    it('address: an address that holds nothing says so', async function () {
        const card = await address.read(host, 'BTC', SOURCE);
        assert.strictEqual(card.description, 'This address holds no tokens right now.');
        assert.strictEqual(card.facts[0].value, '0 XCHAIN');
        assert.strictEqual(card.number, '1');
    });
});

describe('share facts: reads', function () {
    useTables();

    it('action: a mint in full', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'MINT', 5);
        insert(sqlite, 'mints', { action_index: 50, tick_id: 1, amount: '1000', status_id: 1 });
        const { card, reads } = await counted(() => action.read(host, 'BTC', '50'));
        assert.strictEqual(card.title, 'Mint of 1,000 XCHAIN');
        assert.strictEqual(card.status, null);
        assert.strictEqual(card.pictureTick, 'XCHAIN');
        assert.deepStrictEqual(card.facts, [
            { label: 'Block', value: '982,677' },
            { label: 'Time', value: '2027-01-01 22:44 UTC' },
            { label: 'From', value: '1XChai…qQsA' }
        ]);
        assert.ok(card.tags.description.endsWith('Block 982,677, 2027-01-01 22:44 UTC.'), card.tags.description);
        assert.ok(reads <= MAX_READS);
    });

    it('action: a send to one and to 4000 recipients costs the same reads and is summed in the database', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'SEND', 5);
        recipient(sqlite, 100);
        insert(sqlite, 'sends', { action_index: 50, tick_id: 1, destination_id: 100, amount: '2.5', status_id: 1 });
        const one = await counted(() => action.read(host, 'BTC', 50));
        assert.strictEqual(one.card.title, 'Send of 2.5 XCHAIN');
        assert.deepStrictEqual(one.card.facts[0], { label: 'To', value: 'recipi…t100' });
        for(let id = 101; id < 4100; id++){
            recipient(sqlite, id);
            insert(sqlite, 'sends', { action_index: 50, tick_id: 1, destination_id: id, amount: '2.5', status_id: 1 });
        }
        const many = await counted(() => action.read(host, 'BTC', 50));
        assert.strictEqual(many.card.title, 'Send of 10,000 XCHAIN to 4,000 recipients');
        assert.strictEqual(one.reads, many.reads);
        assert.ok(many.reads <= MAX_READS);
    });
});

describe('share facts: reads', function () {
    useTables();

    it('action: parts that are not valid are left out of the sum and named', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'SEND', 5);
        recipient(sqlite, 100); recipient(sqlite, 101);
        insert(sqlite, 'sends', { action_index: 50, tick_id: 1, destination_id: 100, amount: '2', status_id: 1 });
        insert(sqlite, 'sends', { action_index: 50, tick_id: 2, destination_id: 101, amount: '9', status_id: 2 });
        const half = await action.read(host, 'BTC', 50);
        assert.strictEqual(half.title, 'Send of 2 XCHAIN');
        assert.match(half.description, /to recipi…t100\. 1 more part of it was not valid\.$/);
        sqlite.exec('UPDATE sends SET status_id=2');
        const none = await action.read(host, 'BTC', 50);
        assert.strictEqual(none.status, 'Not valid');
        assert.match(none.description, /was not valid \(insufficient funds\)/);
        assert.match(none.tags.title, /\(not valid\) on Bitcoin$/);
    });

    it('action: an airdrop counts the addresses it reached', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'AIRDROP', 5);
        insert(sqlite, 'airdrops', { action_index: 50, tick_id: 1, amount: '10', list_action_index: 12, status_id: 1 });
        for(let id = 100; id < 1300; id++) insert(sqlite, 'credits', { action_index: 50, address_id: id, tick_id: 1, amount: '10' });
        const { card, reads } = await counted(() => action.read(host, 'BTC', 50));
        assert.strictEqual(card.title, 'Airdrop of 10 XCHAIN each');
        assert.deepStrictEqual(card.facts[0], { label: 'Recipients', value: '1,200' });
        assert.ok(reads <= MAX_READS);
    });

    it('action: an unknown type gets a general sentence, a missing action gets no card', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'NEWTYPE', 5);
        const card = await action.read(host, 'BTC', 50);
        assert.strictEqual(card.title, 'Newtype action');
        assert.strictEqual(await action.read(host, 'BTC', 51), null);
        for(const bad of ['', '-1', '1 OR 1=1', '1e3', '99999999999999999999']) assert.strictEqual(await action.read(host, 'BTC', bad), null);
    });
});

describe('share facts: reads', function () {
    useTables();

    it('tx: one action, and a batch of 2 and of 2000, never more than three reads', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'MINT', 5);
        insert(sqlite, 'mints', { action_index: 50, tick_id: 1, amount: '1000', status_id: 1 });
        const single = await counted(() => tx.read(host, 'BTC', HASH.toUpperCase()));
        assert.strictEqual(single.card.title, 'Transaction abab…abab');
        assert.strictEqual(single.card.number, '5');
        assert.match(single.card.description, /1,000 XCHAIN/);
        assert.deepStrictEqual(single.card.facts.map((fact) => fact.label), ['Block', 'Time', 'From']);

        const batchHash = 'cd'.repeat(32);
        addTransaction(sqlite, 6, batchHash);
        addAction(sqlite, 60, 'BATCH', 6);
        insert(sqlite, 'batches', { action_index: 60, status_id: 1 });
        addAction(sqlite, 61, 'MINT', 6); addAction(sqlite, 62, 'SEND', 6);
        const small = await counted(() => tx.read(host, 'BTC', batchHash));
        assert.match(small.card.description, /sent 2 actions in one batch: 1 mint and 1 send\.$/);
        for(let index = 63; index < 2061; index++) addAction(sqlite, index, 'MINT', 6);
        const large = await counted(() => tx.read(host, 'BTC', batchHash));
        assert.match(large.card.description, /sent 2,000 actions in one batch: 1,999 mints and 1 send\.$/);
        assert.deepStrictEqual(large.card.facts.map((fact) => fact.label), ['Block', 'Time', 'From']);
        assert.ok(single.reads <= MAX_READS);
        assert.strictEqual(small.reads, large.reads);
        assert.ok(large.reads <= MAX_READS);
    });
});

describe('share facts: reads', function () {
    useTables();

    it('tx: an action that was not valid is named, since the text only says that it failed', async function () {
        addTransaction(sqlite, 5, HASH);
        addAction(sqlite, 50, 'MINT', 5);
        insert(sqlite, 'mints', { action_index: 50, tick_id: 1, amount: '1000', status_id: 2 });
        const card = await tx.read(host, 'BTC', HASH);
        assert.strictEqual(card.status, 'Not valid');
        assert.doesNotMatch(card.description, /1,000 XCHAIN/);
        assert.deepStrictEqual(card.facts[0], { label: 'Action', value: 'Mint of 1,000 XCHAIN' });
    });

    it('tx: several actions without a batch, and a plain coin transaction', async function () {
        addTransaction(sqlite, 5, HASH);
        const plain = await tx.read(host, 'BTC', HASH);
        assert.strictEqual(plain.description, 'This is a plain Bitcoin transaction without an XChain action.');
        assert.deepStrictEqual(plain.facts.map((fact) => fact.label), ['Block', 'Time', 'From']);
        addAction(sqlite, 50, 'MINT', 5); addAction(sqlite, 51, 'MINT', 5); addAction(sqlite, 52, 'SEND', 5, 1);
        insert(sqlite, 'mints', { action_index: 50, tick_id: 1, amount: '7', status_id: 1 });
        const card = await tx.read(host, 'BTC', HASH);
        assert.strictEqual(card.description, 'This transaction holds 3 actions: 2 mints and 1 send. The first of them: Mint of 7 XCHAIN.');
        assert.deepStrictEqual(card.facts.map((fact) => fact.label), ['Block', 'Time', 'From']);
    });
});

describe('share facts: a waiting transaction', function () {
    const waiting = (data, action) => {
        const { host, statements } = createHost(null);
        host.db.getDecoderMempoolTransaction = async () => { statements.push('mempool'); return { tx_hash: HASH, source: SOURCE, data, first_seen: 1798843492, action }; };
        host.db.decodeMempoolRowCached = (config, row) => row;
        return { host, statements };
    };

    it('says that it waits, with the amount it asks for', async function () {
        const { host, statements } = waiting('MINT|0|XCHAIN|1000|^26248', 'MINT');
        const card = await tx.read(host, 'BTC', HASH);
        assert.strictEqual(card.status, 'Waiting for confirmation');
        assert.strictEqual(card.number, '0');
        assert.match(card.description, /^Mint of 1,000 XCHAIN\. It is waiting to be confirmed/);
        assert.ok(statements.length <= MAX_READS);
    });

    it('never names a token by its number, and knows other types by their name', async function () {
        const numbered = waiting('MINT|0|^5|1000', 'MINT');
        assert.strictEqual((await tx.read(numbered.host, 'BTC', HASH)).description.split('.')[0], 'Mint action');
        const order = waiting('ORDER|0|A|1', 'ORDER');
        assert.strictEqual((await tx.read(order.host, 'BTC', HASH)).description.split('.')[0], 'Order action');
    });

    it('has no card when nobody knows the hash', async function () {
        const { host } = createHost(null);
        host.db.getDecoderMempoolTransaction = async () => null;
        assert.strictEqual(await tx.read(host, 'BTC', HASH), null);
        assert.strictEqual(await tx.read(host, 'BTC', 'xyz'), null);
    });
});

describe('share facts: a waiting transaction through the real mempool readers', function () {
    const ALICE = '1Dcr1u9cXjqquWZbRYTVFMKUfuAghMK5nN';
    const read = async (data) => {
        const row = data && { tx_hash: HASH, source: ALICE, data: Buffer.from(data), first_seen: 1798844802 };
        const { host, statements } = createHost(null, (query) => row && /mempool_transactions/.test(query) ? [row] : null);
        host.db.util = new Utility({ configInfo: host.configInfo });
        host.db.decoderDb = { BTC: 'Decoder' };
        const card = await tx.read(host, 'BTC', HASH);
        assert.ok(statements.length <= MAX_READS, `${statements.length} reads`);
        return card;
    };

    const asked = {
        'MINT|0|XCHAIN|1000|^26248': 'Mint of 1,000 XCHAIN',
        [`SEND|0|XCHAIN|12.5|${SOURCE}`]: 'Send of 12.5 XCHAIN',
        [`SEND|1|XCHAIN|12.5|${SOURCE}|0.5|${ALICE}`]: 'Send of 13 XCHAIN to 2 recipients',
        'ISSUE|0|NEWONE|5': 'Issue of NEWONE'
    };
    for(const [data, title] of Object.entries(asked)) it(title, async function () {
        const card = await read(data);
        assert.strictEqual(card.status, 'Waiting for confirmation');
        assert.ok(card.description.startsWith(`${title}. `), card.description);
        assert.deepStrictEqual(card.facts, [
            { label: 'First seen', value: '2027-01-01 23:06 UTC' },
            { label: 'From', value: '1Dcr1u…K5nN' }
        ]);
    });

    it('a hash nobody knows costs at most three reads', async function () {
        assert.strictEqual(await read(null), null);
    });
});

describe('share facts: every action type stays within three reads', function () {
    for(const type of actionDetail.ACTION_TYPES) for(const format of [0, 1, 2, 4]){
        it(`${type} format ${format}`, async function () {
            const identity = { action: type, action_format: format, action_index: 9, source: SOURCE, tx_index: 5, block_index: 3, timestamp: 1798843492 };
            const head = (query) => /a1\.action_index=\?\s+LIMIT 1$/.test(query) && !/a3\.action,/.test(query) && /a2\.action,\s+a1\.action_format,\s+a1\.action_index,\s+a3\.address as source,\s+b1/.test(query);
            const single = createHost(null, (query) => head(query) ? [identity] : null);
            assert.ok(await action.read(single.host, 'BTC', 9), 'no card');
            assert.ok(single.statements.length <= MAX_READS, `${single.statements.length} reads for the action`);
            const whole = createHost(null, (query) => /MIN\(a2\.action_index\)/.test(query) ? [{ ...identity, tx_hash: HASH, members: 1 }] : null);
            assert.ok(await tx.read(whole.host, 'BTC', HASH), 'no card');
            assert.ok(whole.statements.length <= MAX_READS, `${whole.statements.length} reads for the transaction`);
        });
    }
});
