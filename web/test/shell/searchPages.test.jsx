// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    cleanup, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchResults } from '../../src/shell/SearchResults.jsx';
import { matchingPages } from '../../src/shell/searchPlan.js';

afterEach(cleanup);

describe('page search results', () => {
    it('matches page names case-insensitively only after two characters', () => {
        expect(matchingPages('d')).toEqual([]);
        expect(matchingPages('DiSp').map(({ label }) => label)).toEqual([
            'Dispensers',
            'Dispenses',
            'Dispenser Expirations',
            'Dispenser Closes',
            'Dispenser Cancellations',
            'Dispenser Edits',
        ]);
        expect(matchingPages('api').map(({ label, menu, group, root }) => ({
            label, menu, group, root,
        }))).toEqual([{
            label: 'API', menu: 'Developers', group: 'API', root: true,
        }]);
    });

    it('lists up to six matching pages before API matches', async () => {
        const read = vi.fn(async (name, params) => {
            if (name === 'search') {
                return { totals: { tokens: params.COIN === 'TBTC' ? 1 : 0 } };
            }
            return { data: [{ tick: 'DISP' }] };
        });

        render(
            <SearchResults
                network="testnet"
                query="disp"
                client={{ read }}
                legacyBase="https://legacy.example/"
                navigate={vi.fn()}
            />,
        );

        const pageResults = await screen.findByRole('list', { name: 'Page results' });
        const pageLinks = within(pageResults).getAllByRole('link');
        expect(pageLinks.map((link) => link.querySelector('strong').textContent)).toEqual([
            'Dispensers',
            'Dispenses',
            'Dispenser Expirations',
            'Dispenser Closes',
            'Dispenser Cancellations',
            'Dispenser Edits',
        ]);
        expect(pageLinks.map((link) => link.getAttribute('href'))).toEqual([
            'https://legacy.example/TBTC/dispensers',
            'https://legacy.example/TBTC/dispenses',
            'https://legacy.example/TBTC/dispenser_expires',
            'https://legacy.example/TBTC/dispenser_closes',
            'https://legacy.example/TBTC/dispenser_cancels',
            'https://legacy.example/TBTC/dispenser_edits',
        ]);
        expect(within(pageResults).getAllByText('Trade, Dispensers')).toHaveLength(6);
        expect(pageResults.querySelectorAll('svg')).toHaveLength(6);

        const apiResults = await screen.findByRole('list', { name: 'Search results' });
        expect(pageResults.compareDocumentPosition(apiResults) & Node.DOCUMENT_POSITION_FOLLOWING)
            .toBeTruthy();
    });

    it('keeps a transaction hash search and redirect unchanged', async () => {
        const navigate = vi.fn();
        const read = vi.fn(async (name, params) => {
            if (name === 'search') {
                return { totals: { transactions: params.COIN === 'TBTC' ? 1 : 0 } };
            }
            return { data: [{ hash: 'abc123' }] };
        });

        render(
            <SearchResults
                network="testnet"
                query="abc123"
                client={{ read }}
                navigate={navigate}
            />,
        );

        expect(screen.queryByRole('list', { name: 'Page results' })).toBeNull();
        await waitFor(() => expect(navigate).toHaveBeenCalledWith('/TBTC/tx/abc123'));
    });
});
