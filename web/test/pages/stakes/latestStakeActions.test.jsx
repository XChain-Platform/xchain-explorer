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
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LatestStakeActions } from '../../../src/pages/stakes/LatestStakeActions.jsx';
import styles from '../../../src/pages/stakes/latestStakeActions.module.css';
import tagStyles from '../../../src/parts/parts.module.css';

const stylesheet = readFileSync(
    'web/src/pages/stakes/latestStakeActions.module.css',
    'utf8',
);

const NOW = 1_800_000_000;
const DAY = 86_400;
const SOURCE = 'tb1q25q0000000000000000000000000000uxjc09e';
const UNSTAKE_SOURCE = 'n3qd8tU000000000000000000000000003bmHG6P';

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

function renderActions(overrides = {}) {
    vi.useFakeTimers();
    vi.setSystemTime(NOW * 1000);
    return render(
        <LatestStakeActions
            stake={{
                coin: 'TBTC',
                source: SOURCE,
                status: 'valid',
                amount: '100.00000000',
                block_index: 156284,
                timestamp: NOW - (54 * DAY),
            }}
            unstake={{
                coin: 'TBTC',
                source: UNSTAKE_SOURCE,
                status: 'completed',
                amount: '25000.00000000',
                block_index: 154319,
                timestamp: NOW - (60 * DAY),
                cooldown_end_block: 156412,
                tip: 156500,
            }}
            {...overrides}
        />,
    );
}

describe('LatestStakeActions', () => {
    it('renders the newest stake and unstake with links, status, and figures', () => {
        const view = renderActions();

        expect(view.getByRole('heading', { name: 'Latest actions' })).toBeTruthy();
        expect(view.getByText('newest of each')).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Stake, 54 days ago' })).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Unstake, 60 days ago' })).toBeTruthy();

        const address = view.getByRole('link', { name: SOURCE });
        expect(address.getAttribute('href')).toBe(`/TBTC/address/${SOURCE}`);
        expect(address.querySelector('[title]')?.getAttribute('title')).toBe(SOURCE);

        const valid = view.getByText('valid');
        expect(valid.classList.contains(tagStyles.success)).toBe(true);
        expect(view.getByText('completed')).toBeTruthy();
        expect(view.getByText('100')).toBeTruthy();
        expect(view.getByText('25,000')).toBeTruthy();
        expect(view.getByRole('link', { name: '156,284' }).getAttribute('href'))
            .toBe('/TBTC/block/156284');
        expect(view.getByText('Cooldown ended')).toBeTruthy();
        expect(view.getByRole('link', { name: 'block 156,412' }).getAttribute('href'))
            .toBe('/TBTC/block/156412');
    });

    it('separates the two action sections with the large spacing token', () => {
        const view = renderActions();
        const stake = view.getByRole('heading', { name: 'Stake, 54 days ago' })
            .closest('section');
        const unstake = view.getByRole('heading', { name: 'Unstake, 60 days ago' })
            .closest('section');
        const actionsRule = stylesheet.match(/\.actions\s*\{([^}]*)\}/u)?.[1];

        expect(stake.parentElement).toBe(unstake.parentElement);
        expect(stake.parentElement.classList.contains(styles.actions)).toBe(true);
        expect(actionsRule).toContain('gap: var(--xc-space-4);');
    });

    it('shows a future cooldown without linking to its unavailable block', () => {
        const view = renderActions({
            unstake: {
                coin: 'TLTC',
                source: UNSTAKE_SOURCE,
                status: 'valid',
                amount: '25',
                block_index: 154319,
                timestamp: NOW - (60 * DAY),
                cooldown_end_block: 156412,
                tip: 156411,
            },
        });

        expect(view.getByText('Cooldown ends')).toBeTruthy();
        expect(view.getByText('block 156,412')).toBeTruthy();
        expect(view.queryByRole('link', { name: 'block 156,412' })).toBeNull();
    });

    it('renders both empty lines', () => {
        const view = renderActions({ stake: null, unstake: null });

        expect(view.getByText('No stake yet.')).toBeTruthy();
        expect(view.getByText('No unstake yet.')).toBeTruthy();
    });

    it('renders one busy loading line', () => {
        const view = renderActions({ loading: true });
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryByText('No stake yet.')).toBeNull();
        expect(view.queryByText('No unstake yet.')).toBeNull();
    });
});
