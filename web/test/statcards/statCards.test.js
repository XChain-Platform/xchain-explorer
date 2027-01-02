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

import { describe, expect, it } from 'vitest';

import { statCards } from '../../src/pages/home/statCards.js';

function chain(base, actionsTotal, tokens, block, fee) {
    return {
        base,
        ok: true,
        actionsTotal,
        network: {
            coin: { price: { usd: base === 'BTC' ? '60000.00' : '0.00' } },
            fee: { low: fee },
            network: { block },
            totals: { tokens },
        },
    };
}

function input(price = '0.5') {
    return {
        chains: [
            chain('BTC', '10', '4', '880000', '2'),
            chain('DOGE', '20', '5', '5500000', '3'),
            chain('LTC', '30', '6', '2900000', '4'),
        ],
        xchain: {
            ok: true,
            body: {
                market: {
                    price,
                    floor: '0.25',
                },
            },
        },
    };
}

describe('statCards', () => {
    it('returns the five cards in the approved order', () => {
        expect(statCards(input()).map(({ label }) => label)).toEqual([
            'XCHAIN price',
            'Actions',
            'Tokens',
            'Latest blocks',
            'Fees',
        ]);
    });

    it('converts the XCHAIN price and floor through the BTC dollar price', () => {
        expect(statCards(input())[0]).toEqual({
            label: 'XCHAIN price',
            value: '$30,000.00',
            sub: { floor: '$15,000.00' },
        });
    });

    it.each([
        ['a zero market price', input('0.00000000')],
        ['a missed token read', { ...input(), xchain: { ok: false, body: null } }],
    ])('reports no trades for %s', (_case, value) => {
        expect(statCards(value)[0]).toEqual({
            label: 'XCHAIN price',
            value: null,
            sub: { noTrades: true },
        });
    });

    it('nulls the BTC-dependent price, height, and fee after a failed BTC read', () => {
        const value = input();
        value.chains[0].ok = false;
        const cards = statCards(value);

        expect(cards[0]).toEqual({ label: 'XCHAIN price', value: null, sub: null });
        expect(cards[3].value).toEqual({ base: 'BTC', height: null });
        expect(cards[4].value).toEqual({ base: 'BTC', amount: null, unit: 'sats/vB' });
    });

    it('sums actions and tokens only across successful chains', () => {
        const value = input();
        expect(statCards(value).slice(1, 3)).toEqual([
            {
                label: 'Actions',
                value: 60,
                sub: 'Across BTC, DOGE and LTC',
                pending: null,
            },
            { label: 'Tokens', value: 15, sub: null },
        ]);

        value.chains[1].ok = false;
        const cards = statCards(value);
        expect(cards[1].value).toBe(40);
        expect(cards[2].value).toBe(10);
        expect(cards[3].sub[0]).toEqual({ base: 'DOGE', height: null });
    });

    it('returns chain heights and the three fee units in chain order', () => {
        const cards = statCards(input());

        expect(cards[3]).toEqual({
            label: 'Latest blocks',
            value: { base: 'BTC', height: 880000 },
            sub: [
                { base: 'DOGE', height: 5500000 },
                { base: 'LTC', height: 2900000 },
            ],
        });
        expect(cards[4]).toEqual({
            label: 'Fees',
            value: { base: 'BTC', amount: '2', unit: 'sats/vB' },
            sub: [
                { base: 'DOGE', amount: '3', unit: 'koinu/byte' },
                { base: 'LTC', amount: '4', unit: 'lits/byte' },
            ],
        });
    });

    it('does not change its input', () => {
        const value = input();
        const before = structuredClone(value);

        statCards(value);

        expect(value).toEqual(before);
    });

    it('does not throw when fields are missing', () => {
        expect(statCards()).toHaveLength(5);
        expect(statCards({ chains: [{ ok: true }], xchain: { ok: true } })).toHaveLength(5);
    });
});
