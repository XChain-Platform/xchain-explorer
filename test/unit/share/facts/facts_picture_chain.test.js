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
 * A card shows a token's picture only when the action surely means the token
 * of that name on the page's own chain, for every type and every chain.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const os = require('os');
const path = require('path');
const fixture = require('./support/facts_fixture.js');
const { PNG, tokenRow, standInOutside } = require('../support/stand_ins.js');
const { ACTION_TYPES } = require('../../../../src/action-detail');
const { WORDS, describe: describeAction } = require('../../../../src/share/facts/words.js');
const { actionCard } = require('../../../../src/share/facts/action.js');
const { SharePreviews } = require('../../../../src/share/service.js');
const { shareSettings } = require('../../../../src/share/settings.js');
const { parseSharePath } = require('../../../../src/share/paths.js');
const { COIN_CODES, coinOf } = require('../../../../src/share/coins.js');

const { SOURCE, HASH } = fixture;
const PICTURE = 'https://art.example/art.png';
const BASES = ['BTC', 'LTC', 'DOGE'];
const OFFERS = ['DISPENSER', 'DISPENSER_CANCEL', 'DISPENSER_CLOSE', 'DISPENSER_EDIT', 'DISPENSER_EXPIRE', 'DISPENSE',
    'ORDER', 'ORDER_CANCEL', 'ORDER_EDIT', 'ORDER_EXPIRE', 'ORDER_MATCH', 'SWAP', 'SWAP_CANCEL', 'SWAP_EDIT', 'SWAP_EXPIRE', 'SWAP_MATCH'];
const TRADES = OFFERS.filter((type) => /^(ORDER|SWAP)/.test(type));

// Each way an action names a token together with its chain: the type, its format and its fields.
const NAMED = [
    ...OFFERS.map((type) => [`${type}, the side given`, type, 0, (coin) => ({ give_coin: coin, give_tick: 'ART', get_coin: 'BTC' })]),
    ...TRADES.map((type) => [`${type}, the side asked for`, type, 0, (coin, own) => ({ give_coin: own, give_tick: null, get_coin: coin, get_tick: 'ART' })]),
    ['PRICE', 'PRICE', 1, (coin) => ({ coin, tick: 'ART', fiat: 'USD', value: '1' })]
];

// The types whose token is always one of the action's own chain, and the field that names it.
const OWN = { AIRDROP: 'tick', BET: 'tick', BET_EDIT: 'tick', BET_EXPIRE: 'tick', CALLBACK: 'tick', DEPOSIT: 'tick',
    DESTROY: 'tick', DIVIDEND: 'tick', ISSUE: 'tick', MINT: 'tick', SEND: 'tick', SLEEP: 'tick', STAKE: 'tick',
    UNSTAKE: 'tick', VOTE: 'delegation_tick', WITHDRAW: 'tick' };
const GAS_ONLY = ['COLLECT', 'SLASH'];

const chainOfPage = (page) => ({ coin: page, network: coinOf(page).network, chainName: 'x', place: 'x' });
const identityOf = (action, format) => ({ action, action_format: format, action_index: 10, block_index: 100, timestamp: 1798843492, source: SOURCE, tx_index: 5 });

/** The picture a page's card gets, with every token the service asked for. */
async function picture(page, kind, type, format, fields){
    const identity = identityOf(type, format);
    const asked = [];
    const { host } = fixture.createHost(null, (query) => /MIN\(a2\.action_index\)/.test(query)
        ? [{ ...identity, tx_hash: HASH, members: 1 }] : [{ ...identity, status: 'valid', ...fields }]);
    const answer = host.db.doQuery;
    host.db.doQuery = async (config, query, args) => {
        if(!/FROM\s+index_tickers t2/.test(query)) return answer(config, query, args);
        asked.push(`${config.coin}/${args[1]}`);
        return [tokenRow(args[1], { description: PICTURE })];
    };
    host.db.util.plainDecimal = String;
    host.observeCoinTip = async () => {};
    const previews = new SharePreviews(host, { ...shareSettings({}), drawing: true, cacheDir: path.join(os.tmpdir(), 'unused') },
        { outside: standInOutside({ [PICTURE]: PNG }) });
    previews.plain.has = async () => false;
    const found = await previews.describe(parseSharePath(`/${page}/${kind}/${kind === 'tx' ? HASH : 10}`));
    assert.strictEqual(found.entry.card.status, null);
    return { url: found.picture && found.picture.url, pictures: found.entry.pictures.length, asked };
}

const NO_PICTURE = { url: null, pictures: 0, asked: [] };

describe('share facts: the chain of a card\'s picture', function () {
    it('a price on TDOGE for ART of BTC never takes the picture of ART on TDOGE', async function () {
        const fields = { coin: 'BTC', tick: 'ART', fiat: 'USD', value: '1' };
        for(const kind of ['action', 'tx']) assert.deepStrictEqual(await picture('TDOGE', kind, 'PRICE', 1, fields), NO_PICTURE);
    });

    for(const [name, type, format, fields] of NAMED) it(`${name}: a picture on the named chain only`, async function () {
        for(const page of COIN_CODES) for(const base of BASES) for(const coin of [base, base.toLowerCase()]){
            const own = coinOf(page).base;
            const want = base === own ? 'ART' : null;
            const info = { ...identityOf(type, format), status: 'valid', ...fields(coin, own) };
            assert.strictEqual(actionCard(chainOfPage(page), info).pictureTick, want, `${page} page, ${coin}`);
        }
        for(const kind of ['action', 'tx']){
            assert.deepStrictEqual(await picture('TLTC', kind, type, format, fields('DOGE', 'LTC')), NO_PICTURE);
            assert.deepStrictEqual(await picture('TLTC', kind, type, format, fields('LTC', 'LTC')),
                { url: PICTURE, pictures: 1, asked: ['TLTC/ART'] });
        }
    });

    for(const [name, type, format, fields] of NAMED) it(`${name}: a chain that is missing, unknown or of another network gives none`, function () {
        for(const page of COIN_CODES) for(const coin of [undefined, null, '', ' ', 'XYZ', 'constructor', ...COIN_CODES]){
            const own = coin === page || coin === coinOf(page).base;
            const info = { ...identityOf(type, format), status: 'valid', ...fields(coin, coinOf(page).base) };
            assert.strictEqual(actionCard(chainOfPage(page), info).pictureTick, own ? 'ART' : null, `${page} page, ${coin}`);
        }
    });

    it('an offer never falls back to its other side when the side it shows is on another chain', function () {
        for(const type of TRADES){
            const info = { ...identityOf(type, 0), status: 'valid', give_coin: 'BTC', give_tick: 'ART', get_coin: 'DOGE', get_tick: 'OTHER' };
            assert.strictEqual(actionCard(chainOfPage('TDOGE'), info).pictureTick, null, type);
        }
    });
});

describe('share facts: the chain of a card\'s picture', function () {
    it('XBRIDGE: a token that left has its picture, one that arrived under its name at home has none', async function () {
        for(const page of COIN_CODES) for(const dest of BASES){
            const tickOf = (format, tick) => actionCard(chainOfPage(page),
                { ...identityOf('XBRIDGE', format), status: 'valid', tick, dest_chain: dest, src_chain: 'BTC' }).pictureTick;
            for(const format of [3, 4]) assert.strictEqual(tickOf(format, 'ART'), 'ART');
            for(const format of [0, 1, 2]) assert.strictEqual(tickOf(format, 'XCHAIN'), 'XCHAIN');
            for(const tick of ['ART', 'art', 'xchain']) assert.strictEqual(tickOf(5, tick), null);
        }
        for(const kind of ['action', 'tx'])
            assert.deepStrictEqual(await picture('TDOGE', kind, 'XBRIDGE', 5, { tick: 'ART', src_chain: 'BTC', dest_chain: 'DOGE' }), NO_PICTURE);
    });

    it('every other type names a token of its own chain or none, whatever chains stand beside it', function () {
        const chained = new Set([...NAMED.map((one) => one[1]), 'XBRIDGE']);
        const beside = { coin: 'BTC', give_coin: 'BTC', get_coin: 'BTC', coin1: 'BTC', coin2: 'LTC', chain: 'BTC', dest_chain: 'BTC', src_chain: 'BTC',
            target_chain: 'BTC', origin_chain: 'BTC', home_chain: 'BTC', a_chain: 'BTC', b_chain: 'LTC', a_tick: 'ART', b_tick: 'ART',
            give_tick: 'ART', get_tick: 'ART' };
        for(const type of new Set([...ACTION_TYPES, ...Object.keys(WORDS)])) if(!chained.has(type)) for(let format = 0; format < 8; format++){
            const none = { ...identityOf(type, format), status: 'valid', ...beside };
            const gas = GAS_ONLY.includes(type) || ['STAKE', 'UNSTAKE'].includes(type);
            assert.strictEqual(actionCard(chainOfPage('TDOGE'), none).pictureTick, gas ? 'XCHAIN' : null, `${type} ${format}`);
            if(!OWN[type]) continue;
            const own = { ...none, type: 2, [OWN[type]]: 'MINE', ...(type === 'VOTE' ? { delegate_to: SOURCE } : {}) };
            const shown = actionCard(chainOfPage('TDOGE'), own).pictureTick;
            assert.ok(shown === 'MINE' || (type === 'VOTE' && format === 2 && shown === null), `${type} ${format}: ${shown}`);
        }
    });

    it('a type that starts to name a chain for its token has to be listed here', function () {
        const fields = { tick: 'ART', give_tick: 'ART', get_tick: 'ART', delegation_tick: 'ART', delegate_to: SOURCE, fiat: 'USD' };
        const found = Object.keys(WORDS).filter((type) => [0, 1, 2, 3, 4, 5, 6, 7]
            .some((format) => 'tickCoin' in describeAction(type, { action_format: format, ...fields })));
        assert.deepStrictEqual(found.sort(), [...new Set([...NAMED.map((one) => one[1]), 'XBRIDGE'])].sort());
    });
});
