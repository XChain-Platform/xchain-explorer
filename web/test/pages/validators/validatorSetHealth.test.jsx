// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import landingCardStyles from '../../../src/parts/landing/landingCard.module.css';
import { ValidatorSetHealth } from '../../../src/pages/validators/ValidatorSetHealth.jsx';
import { EXPLORER_ICONS } from '../../../src/style-guide/sections/IconsSection.jsx';

const NOW = 1_800_000_000;

function summary(overrides = {}) {
    const { valid: validOverrides = {}, ...summaryOverrides } = overrides;

    return {
        tip: 156300,
        stake_rows: {
            rows: 20,
            valid_rows: 18,
            invalid_rows: 2,
            invalid_by_status: { orphaned: 2 },
        },
        valid: {
            rows: 18,
            active_rows: 12,
            pending_rows: 0,
            deactivated_rows: 6,
            signing_keys: 9,
            active_signing_keys: 7,
            stakers: 16,
            active_stake: '250110.00000000',
            valid_stake: '400110.00000000',
            new_stake_rows: 13,
            top_up_rows: 5,
            latest_deactivation_block: 155418,
            newest_stake: { block_index: 156290, timestamp: NOW - 40 * 86400 },
            newest_join: { block_index: 156284, timestamp: NOW - 54 * 86400 },
            last_24h: 0,
            last_7d: 1,
            ...validOverrides,
        },
        hub_status: {
            rows: { active: 11, peered: 2, unregistered: 5, other: 0 },
            active_rows: { active: 10, peered: 0, unregistered: 2, other: 0 },
        },
        capabilities: null,
        attestations: null,
        ...summaryOverrides,
    };
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('ValidatorSetHealth', () => {
    it('registers its icon in the style guide catalog', () => {
        expect(EXPLORER_ICONS.some(([name]) => name === 'HeartPulse')).toBe(true);
    });

    it('renders as a hero landing card', () => {
        const view = render(<ValidatorSetHealth summary={summary()} />);
        const card = view.getByRole('heading', { name: 'Validator set health' })
            .closest('section');

        expect(card.classList.contains(landingCardStyles.hero)).toBe(true);
    });

    it('renders the health figure, state legend, and four summary tiles', () => {
        vi.spyOn(Date, 'now').mockReturnValue(NOW * 1000);
        const view = render(<ValidatorSetHealth summary={summary()} />);

        expect(view.getByText('12 of 18')).toBeTruthy();
        expect(view.getByText(
            'valid stake rows are active, held by 7 signing keys',
        )).toBeTruthy();

        const legend = view.getByRole('list', { name: 'Valid stake rows by state legend' });
        const entries = within(legend).getAllByRole('listitem');
        expect(entries).toHaveLength(3);
        expect(entries[0].textContent).toBe('active, hub active10');
        expect(entries[1].textContent).toBe('active, unregistered2');
        expect(entries[2].textContent).toBe('deactivated6');

        const activeStake = view.getByText('Active stake').closest('section');
        expect(activeStake.textContent).toBe('Active stake250,110of 400,110 valid');
        const deactivated = view.getByText('Deactivated').closest('section');
        expect(deactivated.textContent).toBe('Deactivated6latest at block 155,418');
        const versions = view.getByText('Stake versions').closest('section');
        expect(versions.textContent)
            .toBe('Stake versions5 v2top-ups; 13 new stakes are v1');
        const newest = view.getByText('Newest join').closest('section');
        expect(newest.textContent).toBe('Newest join54 daysago, block 156,284');
    });

    it('uses one active segment when hub status is unavailable', () => {
        const view = render(<ValidatorSetHealth summary={summary({ hub_status: null })} />);
        const bar = view.getByRole('img', { name: 'Valid stake rows by state' });

        expect([...bar.querySelectorAll('[data-segment]')].map((part) => part.dataset.segment))
            .toEqual(['active', 'deactivated']);
        const legend = view.getByRole('list', { name: 'Valid stake rows by state legend' });
        expect(within(legend).getByText('active')).toBeTruthy();
        expect(within(legend).queryByText('active, hub active')).toBeNull();
    });

    it('renders only the card head and message for an empty validator set', () => {
        const view = render(<ValidatorSetHealth summary={summary({
            valid: { rows: 0 },
        })} />);

        expect(view.getByRole('heading', { name: 'Validator set health' })).toBeTruthy();
        expect(view.getByText('now')).toBeTruthy();
        expect(view.getByText('No validators have staked on this chain yet.')).toBeTruthy();
        expect(view.queryByRole('img', { name: 'Valid stake rows by state' })).toBeNull();
        expect(view.queryByText('Active stake')).toBeNull();
    });

    it('renders only its counting state for a null valid section', () => {
        const view = render(
            <ValidatorSetHealth summary={{ ...summary(), valid: null }} />,
        );

        expect(view.getByRole('heading', { name: 'Validator set health' })).toBeTruthy();
        expect(view.getByText('Still counting')).toBeTruthy();
        expect(view.queryByText(/not available/i)).toBeNull();
        expect(view.queryByRole('img', { name: 'Valid stake rows by state' })).toBeNull();
        expect(view.queryByText('Active stake')).toBeNull();
    });
});
