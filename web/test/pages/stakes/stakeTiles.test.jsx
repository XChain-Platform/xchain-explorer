// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StakeTiles } from '../../../src/pages/stakes/StakeTiles.jsx';

const stylesheet = readFileSync('web/src/pages/stakes/stakeTiles.module.css', 'utf8');
const sample = {
    coins: ['TBTC', 'TDOGE', 'TLTC'],
    failed: [],
    byChain: { TBTC: 19, TDOGE: 1, TLTC: 0 },
    stakeRows: 20,
    validRows: 18,
    deactivatedRows: 6,
    stakers: 13,
    stakerCoins: ['TBTC'],
    unstakes: { rows: 7, completed: 6, cooling: 0, invalid: 1, other: 0 },
    months: [],
    latestStake: null,
    latestUnstake: null,
};

afterEach(cleanup);

describe('StakeTiles', () => {
    it('renders the four statistics and testnet chain lines in order', () => {
        const view = render(<StakeTiles data={sample} network="testnet" />);
        const tiles = within(view.getByRole('region', { name: 'Stake statistics' }));

        expect(tiles.getAllByText(/Stake actions by chain|Valid stakes|Distinct stakers|Unstake actions/)
            .map((label) => label.textContent)).toEqual([
            'Stake actions by chain',
            'Valid stakes',
            'Distinct stakers',
            'Unstake actions',
        ]);
        expect(tiles.getAllByRole('listitem').map((line) => line.textContent)).toEqual([
            'Bitcoin19',
            'Dogecoin1',
            'Litecoin0',
        ]);
        expect(tiles.getByText('of 20 rows')).toBeTruthy();
        expect(tiles.getByText(
            'These are the validator set; 6 have since deactivated.',
        )).toBeTruthy();
        expect(tiles.getByText('Across the valid rows on Bitcoin.')).toBeTruthy();
        expect(tiles.getByText(
            '6 completed, 1 invalid, none cooling down.',
        )).toBeTruthy();
        expect(tiles.getAllByText('all time')).toHaveLength(4);
    });

    it('handles singular deactivation and multiple staker chains', () => {
        const data = {
            ...sample,
            deactivatedRows: 1,
            stakerCoins: ['TBTC', 'TDOGE'],
        };
        const view = render(<StakeTiles data={data} network="testnet" />);

        expect(view.getByText(
            'These are the validator set; 1 has since deactivated.',
        )).toBeTruthy();
        expect(view.getByText(
            'Across the valid rows on Bitcoin and Dogecoin.',
        )).toBeTruthy();
    });

    it('handles empty stakes and unstakes', () => {
        const data = {
            ...sample,
            stakeRows: 0,
            validRows: 0,
            deactivatedRows: 0,
            stakers: 0,
            stakerCoins: [],
            unstakes: { rows: 0, completed: 0, cooling: 0, invalid: 0, other: 0 },
        };
        const view = render(<StakeTiles data={data} network="testnet" />);

        expect(view.getByText(
            'These are the validator set; none have deactivated.',
        )).toBeTruthy();
        expect(view.getByText('No valid stake rows yet.')).toBeTruthy();
        expect(view.getByText('No unstakes yet.')).toBeTruthy();
    });

    it('includes other and cooling unstake counts when present', () => {
        const data = {
            ...sample,
            unstakes: { rows: 12, completed: 6, cooling: 2, invalid: 1, other: 3 },
        };
        const view = render(<StakeTiles data={data} network="testnet" />);

        expect(view.getByText(
            '6 completed, 1 invalid, 3 other, 2 cooling down.',
        )).toBeTruthy();
    });

    it('renders null figures as dashes without units or descriptions', () => {
        const data = {
            ...sample,
            byChain: { TBTC: null, TDOGE: null, TLTC: null },
            stakeRows: null,
            validRows: null,
            deactivatedRows: null,
            stakers: null,
            stakerCoins: [],
            unstakes: null,
        };
        const view = render(<StakeTiles data={data} network="testnet" />);

        expect(view.getAllByText('–')).toHaveLength(6);
        expect(view.queryByText(/of .* rows/)).toBeNull();
        expect(view.queryByText('sources')).toBeNull();
        expect(view.queryByText(/^These are/)).toBeNull();
        expect(view.queryByText(/^Across/)).toBeNull();
    });

    it('shows all four tiles in the loading state', () => {
        const view = render(<StakeTiles data={null} network="testnet" />);
        const loading = view.getAllByText('Loading');

        expect(loading).toHaveLength(4);
        expect(loading.every((item) => item.getAttribute('aria-busy') === 'true')).toBe(true);
        expect(view.queryAllByRole('listitem')).toHaveLength(0);
        expect(view.getAllByText('all time')).toHaveLength(4);
    });

    it('uses four, two, and one responsive columns with the required gap', () => {
        expect(stylesheet).toContain('grid-template-columns: repeat(4, minmax(0, 1fr));');
        expect(stylesheet).toContain('gap: var(--xc-space-4);');
        expect(stylesheet).toMatch(/@media \(max-width: 1023px\)[\s\S]*repeat\(2, minmax\(0, 1fr\)\)/u);
        expect(stylesheet).toMatch(/@media \(max-width: 599px\)[\s\S]*minmax\(0, 1fr\)/u);
    });
});
