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
 * The words of the cards, over answers the live explorer gave.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const answers = require('./support/live_answers.json');
const actionDetail = require('../../../../src/action-detail');
const parts = require('../../../../src/share/facts/parts.js');
const { WORDS, describe: describeAction } = require('../../../../src/share/facts/words.js');
const { actionCard } = require('../../../../src/share/facts/action.js');
const { verdict } = require('../../../../src/share/facts/action_reads.js');

const CHAIN = { coin: 'BTC', network: 'mainnet', chainName: 'Bitcoin', place: 'Bitcoin' };
const card = (key) => actionCard(CHAIN, answers[key]);
const REVERSE = String.fromCodePoint(0x202e);
const NUL = String.fromCodePoint(0);

describe('share facts: words for live answers', function () {
    const titles = {
        'BTC 157305': 'Mint of 1,000 XCHAIN',
        'BTC 152946': 'Send of 0.0000001 XCHAIN to 10 recipients',
        'BTC 152943': 'Send of 296.37129026 XCHAIN',
        'BTC 157222': 'Change of ARVIK',
        'BTC 152899': 'Issue of 4:20',
        'BTC 151068': 'Dispenser for XCHAINISHERE',
        'BTC 151063': 'Swap: XCHAINISHERE for XCHAIN',
        'BTC 156944': 'File “ARVIK.json”',
        'BTC 150602': 'Stake of 25,000 XCHAIN',
        'TBTC 374': 'Dispense of 10 JAVIERTEST',
        'TBTC 545': 'Order: BTC for XCHAIN',
        'TBTC 581': 'Airdrop of 10 DOGE.BRPB1201 each',
        'TBTC 642': 'Send of 8,000 LNCHREH1211 to 8,000 recipients',
        'TBTC 368': 'Batch of 2 actions',
        'TLTC 87': 'Bridge of XCHAIN to Litecoin',
        'DOGE 53846': 'Price rounds 29,784 to 29,789'
    };
    for(const [key, title] of Object.entries(titles))
        it(`${key}: ${title}`, () => assert.strictEqual(card(key).title, title));

    it('marks what was not valid and gives the reason', function () {
        assert.strictEqual(card('TBTC 36').status, 'Not valid');
        assert.match(card('TBTC 36').description, /source and get address can not be same/);
        assert.match(card('TBTC 565').description, /the contract refused it/);
        assert.match(card('TBTC 651').description, /tick: length/);
    });

    it('judges a contract sent in parts by its assembly', function () {
        assert.strictEqual(card('TBTC 211').description.includes('not complete'), false);
        assert.match(card('TDOGE 5562').description, /not complete yet/);
    });

    it('gives every example two to four facts, tags and plain digits as its number', function () {
        for(const key of Object.keys(answers)){
            const one = card(key);
            assert.ok(one.facts.length >= 2 && one.facts.length <= 4, key);
            assert.match(one.number, /^\d+$/);
            for(const text of Object.values(one.tags)) assert.ok(text && !text.includes('undefined') && !text.includes('null'), key);
            assert.ok(one.facts.every((fact) => typeof fact.value === 'string' && fact.value), key);
        }
    });

    it('never says what an offer costs', function () {
        for(const key of ['BTC 151068', 'BTC 151063', 'TBTC 374', 'TBTC 545', 'TBTC 316', 'TDOGE 5562']){
            const asked = parts.amount(answers[key].get_amount);
            const said = JSON.stringify([card(key).title, card(key).description, card(key).facts[0]]);
            assert.ok(!new RegExp(`(^|[^\\d.,])${asked.replace(/\./g, '\\.')} (${answers[key].get_tick || answers[key].get_coin})`).test(said), `${key}: ${said}`);
        }
    });
});

describe('share facts: words for every type', function () {
    it('has own words for every type the explorer knows but UNKNOWN', function () {
        assert.deepStrictEqual(actionDetail.ACTION_TYPES.filter((type) => !WORDS[type]), ['UNKNOWN']);
    });

    it('stays readable when an answer carries nothing but its type', function () {
        for(const type of [...actionDetail.ACTION_TYPES, 'SOMETHING_NEW', 'constructor'])
            for(let format = 0; format < 8; format++){
                const { title, sentence } = describeAction(type, { action_format: format });
                assert.ok(title && sentence, type);
                assert.ok(!/undefined|null|NaN|\[object/.test(title + sentence), `${type} ${format}: ${title} ${sentence}`);
            }
    });

    it('tells an unknown status instead of claiming success', function () {
        const info = { action: 'MINT', action_index: 1, tick: 'A', amount: '1', source: 'someone', tx_index: 4 };
        assert.strictEqual(actionCard(CHAIN, info).description, 'The status of this action is not available.');
        assert.strictEqual(verdict({ ...info, action: 'ROLLCALL' }).known, true);
    });
});

describe('share facts: amounts, times and strangers\' texts', function () {
    it('writes amounts in full, grouped and never rounded', function () {
        const cases = {
            '1000': '1,000', '1000.50000000': '1,000.5', '0.000000000000000001': '0.000000000000000001', '1e-8': '0.00000001',
            '2.5e3': '2,500', '-1234.5': '-1,234.5', '0': '0', '0.0': '0', '007': '7',
            '999999999999999999.999999999': '999,999,999,999,999,999.999999999'
        };
        for(const [value, text] of Object.entries(cases)) assert.strictEqual(parts.amount(value), text);
    });

    it('marks a shortened amount clearly', function () {
        assert.strictEqual(parts.amount('123456789012345678.123456789012345678'), '123,456,789,012,345,678.12345678901…');
        assert.strictEqual(parts.amount('1' + '0'.repeat(40)), '10,000,000,000… (41 digits)');
    });

    it('takes control characters and direction marks out and limits the length', function () {
        assert.strictEqual(parts.plain(`a${REVERSE}b${NUL}c\n\td`), 'ab c d');
        assert.strictEqual(parts.plain('x'.repeat(500), 10), 'xxxxxxxxx…');
        assert.strictEqual(parts.plain('😀'.repeat(20), 5), '😀😀😀😀…');
        assert.strictEqual(parts.plain('a' + String.fromCharCode(0xd800)).isWellFormed(), true);
        const info = { action: 'BROADCAST', action_format: 0, action_index: 1, status: 'valid', message: `<b>hi</b>${REVERSE} ${'y'.repeat(9000)}` };
        const one = actionCard(CHAIN, info);
        assert.ok(one.description.includes('“<b>hi</b> y'));
        assert.ok(Array.from(one.description).length <= 260);
    });

    it('shows a time in UTC and nothing for a missing one', function () {
        assert.strictEqual(parts.time('1798843492'), '2027-01-01 22:44 UTC');
        for(const bad of [null, '', 0, 'x', 1e18]) assert.strictEqual(parts.time(bad), '');
    });

    it('names a test network', async function () {
        const config = { COIN_PREFIXES: { mainnet: '', testnet: 'T' }, COIN_NETWORKS: { DOGE: 'Dogecoin' } };
        const chain = await parts.chainOf({ configInfo: { getConfig: async () => config } }, 'tdoge');
        assert.deepStrictEqual(chain, { coin: 'TDOGE', network: 'testnet', chainName: 'Dogecoin', place: 'Dogecoin testnet' });
    });
});
