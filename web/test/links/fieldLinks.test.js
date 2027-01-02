// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import { coinOnChain } from '../../src/api/networks.js';
import {
    fieldLink, isMined, isTokenName, pageOf, refusedField,
} from '../../src/links/fieldLinks.js';
import { onChain } from '../../src/lists/onChain.js';
import { configs } from '../../src/templates/lists/network.js';

const ADDRESS = 'mpSv5juvz6qzPeW9Ezp112VEcVzjt3JWPP';
const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const href = (name, record, coin = 'TDOGE', more = {}) => (
    fieldLink(name, record[name], { coin, records: [record], ...more })?.href ?? null
);

describe('fieldLink', () => {
    it('leads each kind of value to its page', () => {
        expect(href('destination', { destination: ADDRESS })).toBe(`/TDOGE/address/${ADDRESS}`);
        expect(href('destination', { destination: 'C:LTC:61' })).toBe('/TLTC/contract/61');
        expect(href('tick', { tick: 'XCHAIN' })).toBe('/TDOGE/token/XCHAIN');
        expect(href('tick', { tick: '^10' })).toBe('/TDOGE/token/%5E10');
        expect(href('block_index', { block_index: '68227435' })).toBe('/TDOGE/block/68227435');
        expect(href('list_action_index', { list_action_index: 573 })).toBe('/TDOGE/action/573');
        expect(href('contract_index', { contract_index: '61' })).toBe('/TDOGE/contract/61');
        expect(href('tx_hash', { tx_hash: HASH })).toBe(`/TDOGE/tx/${HASH}`);
    });

    it.each([
        ['coin1_action_index', { coin1: 'DOGE', coin2: 'BTC', coin1_action_index: '5825' }, '/TDOGE/action/5825'],
        ['coin2_action_index', { coin1: 'DOGE', coin2: 'BTC', coin2_action_index: '559' }, '/TBTC/action/559'],
        ['get_address', { get_coin: 'BTC', get_address: ADDRESS }, `/TBTC/address/${ADDRESS}`],
        ['get_tick', { give_coin: 'DOGE', get_coin: 'LTC', get_tick: 'BEER' }, '/TLTC/token/BEER'],
        ['give_action_index', { give_coin: 'BTC', give_action_index: '9' }, '/TBTC/action/9'],
        ['dest_address', { dest_chain: 'LTC', dest_address: ADDRESS }, `/TLTC/address/${ADDRESS}`],
        ['target_contract_index', { target_chain: 'LTC', target_contract_index: '61' }, '/TLTC/contract/61'],
        ['snapshot_block', { chain: 'LTC', snapshot_block: '169625' }, '/TBTC/block/169625'],
        ['anchored_block_index', { chain: 'BTC', anchored_block_index: '169619' }, '/TBTC/block/169619'],
        ['anchor_txid', { chain: 'BTC', anchor_txid: HASH }, `/TDOGE/tx/${HASH}`],
        ['a_action_index', { a_chain: 'BTC', b_chain: 'DOGE', a_action_index: '206' }, '/TBTC/action/206'],
        ['destination', { action: 'MESSAGE', coin: 'BTC', destination: ADDRESS }, `/TBTC/address/${ADDRESS}`],
        ['destination', { action: 'DISPENSE', get_coin: 'BTC', destination: ADDRESS }, `/TBTC/address/${ADDRESS}`],
        ['epoch_height', { action: 'ROLLCALL', epoch_height: '169344' }, '/TBTC/block/169344'],
    ])('leads %s to the chain the action names', (name, record, expected) => {
        expect(href(name, record)).toBe(expected);
    });

    it('leaves a value as text when its chain is unknown', () => {
        expect(coinOnChain('TDOGE', 'XYZ')).toBeNull();
        expect(href('get_tick', { get_coin: 'XYZ', get_tick: 'BEER' })).toBeNull();
    });

    it('keeps the chain a row names after lists of several chains are merged', () => {
        const message = { action: 'MESSAGE', coin: 'BTC', destination: ADDRESS };
        const merged = onChain(message, 'TDOGE');
        expect(merged.coin).toBe('TDOGE');
        expect(onChain(merged, 'TDOGE')).toEqual(merged);
        expect(href('destination', merged)).toBe(`/TBTC/address/${ADDRESS}`);
    });

    it.each([
        ['tick', 'DOGE'], ['tick', ''], ['tick', null], ['destination', 'BURN'], ['destination', ''],
        ['block_index', 0], ['allow_list', '0'], ['tx_hash', 'pending'],
        ['tx_index', '427'], ['checkpoint_seq', '169625'], ['round_number', '18264'], ['memo', 'XCHAIN'],
        ['position', 3], ['amount', '5'],
    ])('draws no link for %s %s', (name, value) => {
        expect(href(name, { [name]: value })).toBeNull();
    });

    it('draws no link for a token, address or contract the answer calls unknown', () => {
        const refused = { tick: 'PLGWIN', destination: ADDRESS, status: 'invalid: TICK (unknown)' };
        expect(refusedField(refused)).toBe('tick');
        expect(href('tick', refused)).toBeNull();
        expect(href('destination', refused)).toBe(`/TDOGE/address/${ADDRESS}`);
        expect(href('contract_index', {
            contract_index: '3258', status: 'invalid: CONTRACT_ACTION_INDEX (unknown)',
        })).toBeNull();
        const call = { target_chain: 'LTC', target_contract_index: '999999' };
        expect(href('target_contract_index', { ...call, result_status: 'no_contract' })).toBeNull();
        expect(href('target_contract_index', { ...call, result_status: 'ok' })).toBe('/TLTC/contract/999999');
        expect(href('tick', { tick: 'PLGWIN', status: 'invalid: TICK (issued by another address)' }))
            .toBe('/TDOGE/token/PLGWIN');
        expect(href('order_action_index', {
            order_action_index: '4467', status: 'invalid: ORDER_ACTION_INDEX (unknown)',
        })).toBe('/TDOGE/action/4467');
    });

    it('draws no link to the action the page already shows', () => {
        const record = { feed_ref: '72' };
        expect(href('feed_ref', record, 'TLTC', { self: '72' })).toBeNull();
        expect(href('feed_ref', record, 'TLTC', { self: '73' })).toBe('/TLTC/action/72');
        const link = { coin1: 'BTC', coin1_action_index: '72' };
        expect(href('coin1_action_index', link, 'TLTC', { self: '72' })).toBe('/TBTC/action/72');
    });

    it('links a planned block only once it must have been mined', () => {
        const record = { block_index: '100', timestamp: '1000000', end_block: '110' };
        const mined = 1000000 + 10 * 60 * 2 + 86400;
        expect(isMined('110', record, 'DOGE', mined + 1)).toBe(true);
        expect(href('end_block', record, 'DOGE', { now: mined + 1 })).toBe('/DOGE/block/110');
        expect(href('end_block', record, 'DOGE', { now: mined - 1 })).toBeNull();
        expect(href('end_block', { end_block: '110' }, 'DOGE')).toBeNull();
        expect(href('end_block', { end_block: '110', resolved_block: '110' }, 'DOGE', { now: 0 }))
            .toBe('/DOGE/block/110');
    });
});

describe('peers', () => {
    it('links the Bitcoin address of a peer, and leaves a place on the network as text', () => {
        const columns = configs.find(({ path }) => path === 'peers').columns
            .filter(({ label }) => label === 'Address' || label === 'Validator');
        expect(columns).toHaveLength(2);
        for (const { link } of columns) {
            expect(link(ADDRESS, {}, { coin: 'TDOGE' })).toBe(`/TBTC/address/${ADDRESS}`);
            expect(link('ws://validator.example:10025', {}, { coin: 'TDOGE' })).toBeNull();
            expect(link(null, {}, { coin: 'TDOGE' })).toBeNull();
        }
    });
});

describe('pageOf', () => {
    it('names no page for a coin, an empty value or a page without a coin', () => {
        expect(isTokenName('LTC', 'TLTC')).toBe(false);
        expect(pageOf('token', 'BTC', 'TLTC')).toBe('/TLTC/token/BTC');
        expect(pageOf('token', 'LTC', 'LTC')).toBeNull();
        expect(pageOf('address', null, 'LTC')).toBeNull();
        expect(pageOf('token', 'XCHAIN', null)).toBeNull();
        expect(pageOf('block', '12.5', 'LTC')).toBeNull();
    });
});
