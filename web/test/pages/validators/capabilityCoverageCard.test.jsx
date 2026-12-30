// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
    CapabilityCoverageCard,
    HIDDEN_CAPABILITIES,
    shownKeyCounts,
} from '../../../src/pages/validators/CapabilityCoverageCard.jsx';

const capabilities = {
    keys: 9,
    rows: 45,
    qualified_rows: 30,
    keys_all_qualified: 6,
    keys_none_qualified: 3,
    by_capability: [
        { capability: 'full_node', keys: 9, qualified_keys: 6 },
        { capability: 'attestation', keys: 9, qualified_keys: 6 },
        { capability: 'oracle_publish', keys: 9, qualified_keys: 6 },
        { capability: 'cross_chain', keys: 9, qualified_keys: 6 },
        { capability: 'price', keys: 9, qualified_keys: 6 },
    ],
};

afterEach(cleanup);

describe('CapabilityCoverageCard', () => {
    it('renders the figure and four capability meters in hub order', () => {
        const view = render(<CapabilityCoverageCard summary={{ capabilities }} />);

        expect(view.getByRole('heading', { level: 3, name: 'Capability coverage' }))
            .toBeTruthy();
        expect(view.getByText('now')).toBeTruthy();
        expect(view.getByText('24 of 36')).toBeTruthy();
        expect(view.getByText('capability rows qualified (9 keys x 4)')).toBeTruthy();

        const meters = view.getAllByRole('meter');
        expect(meters.map((meter) => meter.getAttribute('aria-label'))).toEqual([
            'attestation', 'oracle publish', 'cross chain', 'price',
        ]);
        expect(meters.map((meter) => [
            meter.getAttribute('aria-valuenow'),
            meter.getAttribute('aria-valuemax'),
        ])).toEqual(Array(4).fill(['6', '9']));
        expect(view.getAllByText('6 of 9 qualified')).toHaveLength(4);
        expect(view.getByText(
            'Per key: 6 keys qualify on all 4 capabilities and 3 keys on none, so coverage is all or nothing today.',
        )).toBeTruthy();
    });

    it('leaves full node out of every figure when no key runs one', () => {
        const live = {
            keys: 5,
            rows: 25,
            qualified_rows: 20,
            keys_all_qualified: 0,
            keys_none_qualified: 0,
            by_capability: capabilities.by_capability.map(({ capability }) => ({
                capability, keys: 5, qualified_keys: capability === 'full_node' ? 0 : 5,
            })),
        };
        const view = render(<CapabilityCoverageCard summary={{ capabilities: live }} />);

        expect(HIDDEN_CAPABILITIES).toEqual(['full_node']);
        expect(view.getByText('20 of 20')).toBeTruthy();
        expect(view.getByText('capability rows qualified (5 keys x 4)')).toBeTruthy();
        expect(view.getAllByRole('meter')).toHaveLength(4);
        expect(view.getAllByText('5 of 5 qualified')).toHaveLength(4);
        expect(view.queryByText(/full.node/i)).toBeNull();
        expect(view.getByText(
            'Per key: 5 keys qualify on all 4 capabilities and 0 keys on none, so coverage is all or nothing today.',
        )).toBeTruthy();
    });

    it('leaves the per-key paragraph out when the shown rows do not settle it', () => {
        const open = {
            ...capabilities,
            keys_all_qualified: 0,
            keys_none_qualified: 0,
        };
        const shown = open.by_capability.slice(1);
        const view = render(<CapabilityCoverageCard summary={{ capabilities: open }} />);

        expect(shownKeyCounts(open, shown)).toBeNull();
        expect(shownKeyCounts(capabilities, shown)).toEqual({ all: 6, none: 3 });
        expect(view.getByText('24 of 36')).toBeTruthy();
        expect(view.queryByText(/^Per key:/)).toBeNull();
    });

    it('shows the empty state when full node is the only capability', () => {
        const only = { ...capabilities, by_capability: capabilities.by_capability.slice(0, 1) };
        const view = render(<CapabilityCoverageCard summary={{ capabilities: only }} />);

        expect(view.getByText('No capability rows yet.')).toBeTruthy();
        expect(view.queryAllByRole('meter')).toHaveLength(0);
    });

    it('describes mixed per-key coverage', () => {
        const mixed = {
            ...capabilities,
            keys_all_qualified: 4,
            keys_none_qualified: 3,
            by_capability: capabilities.by_capability.map((item) => (
                item.capability === 'cross_chain' ? { ...item, qualified_keys: 4 } : item
            )),
        };
        const view = render(<CapabilityCoverageCard summary={{ capabilities: mixed }} />);

        expect(view.getByText(
            'Per key: 4 keys qualify on all 4 capabilities, 3 on none and the rest on some.',
        )).toBeTruthy();
    });

    it('shows the unreachable state without a per-key paragraph', () => {
        const view = render(<CapabilityCoverageCard summary={{ capabilities: null }} />);

        expect(view.getByText("The hub's capability rows cannot be reached right now."))
            .toBeTruthy();
        expect(view.queryByText(/^Per key:/)).toBeNull();
        expect(view.queryAllByRole('meter')).toHaveLength(0);
    });

    it('shows the empty state without meters or a per-key paragraph', () => {
        const empty = {
            ...capabilities,
            rows: 0,
            qualified_rows: 0,
            by_capability: [],
        };
        const view = render(<CapabilityCoverageCard summary={{ capabilities: empty }} />);

        expect(view.getByText('No capability rows yet.')).toBeTruthy();
        expect(view.queryByText(/^Per key:/)).toBeNull();
        expect(view.queryAllByRole('meter')).toHaveLength(0);
    });
});
