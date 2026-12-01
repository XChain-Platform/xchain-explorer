/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import { describe, expect, it } from 'vitest';

import { tokenDetailRows } from '../../src/pages/token/detailRows.js';

function tokenBody() {
    return {
        info: {
            coin: 'TBTC',
            tick: 'XCHAIN',
            description: null,
            owner: 'mgassdEpzH2AuKGK9W5FZh8drWYKrpXk6D',
            tick_id: 1,
            bridge_chains: null,
            bridged: 0,
            decimals: 8,
        },
        locks: {
            bridge: false,
            callback: false,
            description: false,
            max_mint: false,
            max_supply: false,
            mint: false,
            mint_supply: false,
            sleep: false,
        },
        mints: {
            max: '10000.00000000',
            address_max: '50000.00000000',
            start_block: 0,
            stop_block: 0,
        },
    };
}

describe('tokenDetailRows', () => {
    it('returns all labels and kinds in display order', () => {
        const rows = tokenDetailRows(tokenBody());

        expect(rows.map(({ label, kind }) => [label, kind])).toEqual([
            ['Tick', 'text'],
            ['Tick ID', 'int'],
            ['Owner', 'address'],
            ['Decimals', 'int'],
            ['Description', 'text'],
            ['Bridge lock', 'lock'],
            ['Callback lock', 'lock'],
            ['Description lock', 'lock'],
            ['Max mint lock', 'lock'],
            ['Max supply lock', 'lock'],
            ['Mint lock', 'lock'],
            ['Mint supply lock', 'lock'],
            ['Sleep lock', 'lock'],
            ['Max mint', 'amount'],
            ['Max mint per address', 'amount'],
            ['Mint start block', 'int'],
            ['Mint stop block', 'int'],
            ['Bridged', 'int'],
            ['Bridge chains', 'list'],
        ]);
    });

    it('maps false and true lock flags to their display values', () => {
        const body = tokenBody();

        expect(tokenDetailRows(body).find(({ label }) => label === 'Max supply lock')?.value)
            .toBe('Unlocked');

        body.locks.max_supply = true;

        expect(tokenDetailRows(body).find(({ label }) => label === 'Max supply lock')?.value)
            .toBe('Locked');
    });

    it('keeps null values and adds decimals to amount rows', () => {
        const rows = tokenDetailRows(tokenBody());

        expect(rows.find(({ label }) => label === 'Description')?.value).toBeNull();
        expect(rows.filter(({ kind }) => kind === 'amount')).toEqual([
            { label: 'Max mint', kind: 'amount', value: '10000.00000000', decimals: 8 },
            {
                label: 'Max mint per address',
                kind: 'amount',
                value: '50000.00000000',
                decimals: 8,
            },
        ]);
    });

    it.each([
        [['DOGE', 'LTC'], ['DOGE', 'LTC']],
        ['DOGE, LTC', ['DOGE', 'LTC']],
        [null, []],
    ])('normalizes bridge chains from %j', (bridgeChains, expected) => {
        const body = tokenBody();
        body.info.bridge_chains = bridgeChains;

        const row = tokenDetailRows(body).find(({ label }) => label === 'Bridge chains');

        expect(row?.value).toEqual(expected);
    });

    it('omits lock rows when locks are missing', () => {
        const body = tokenBody();
        delete body.locks;

        expect(tokenDetailRows(body)).toHaveLength(11);
    });

    it('uses null values when info and mints are missing', () => {
        const rows = tokenDetailRows({});

        expect(rows).toHaveLength(11);
        expect(rows.find(({ label }) => label === 'Tick')?.value).toBeNull();
        expect(rows.find(({ label }) => label === 'Mint start block')?.value).toBeNull();
        expect(rows.find(({ label }) => label === 'Max mint')).toEqual({
            label: 'Max mint',
            kind: 'amount',
            value: null,
            decimals: null,
        });
        expect(rows.find(({ label }) => label === 'Bridge chains')?.value).toEqual([]);
    });

    it('does not change the input object', () => {
        const body = tokenBody();
        const before = structuredClone(body);

        tokenDetailRows(body);

        expect(body).toEqual(before);
    });
});
