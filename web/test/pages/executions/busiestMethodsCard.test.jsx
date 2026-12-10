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
import { afterEach, describe, expect, it } from 'vitest';

import { BusiestMethodsCard } from '../../../src/pages/executions/BusiestMethodsCard.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';

afterEach(cleanup);

describe('BusiestMethodsCard', () => {
    it('catalogs the accent token used by the leader bars', () => {
        expect(TOKEN_VALUES.find(({ name }) => name === '--xc-accent-primary')).toMatchObject({
            light: '#1A7BAC',
            dark: '#1A7BAC',
        });
    });

    it('renders the heading, window, ranked methods, formatted counts, and bar widths', () => {
        const rows = [
            { rank: 1, method: 'poke', count: 6 },
            { rank: 2, method: 'enter', count: 6 },
            { rank: 3, method: 'checkin', count: 6 },
            { rank: 4, method: 'guard', count: 3 },
            { rank: 5, method: 'fail', count: 2 },
            { rank: 6, method: 'open', count: 2 },
            { rank: 7, method: 'stats', count: 2 },
            { rank: 8, method: 'redeem', count: 1 },
        ];
        const view = render(
            <BusiestMethodsCard methods={{ rows, constructorCalls: 0 }} />,
        );
        const items = within(view.getByRole('list')).getAllByRole('listitem');
        const fills = view.container.querySelectorAll('[class*="fill"]');

        expect(view.getByRole('heading', { level: 3, name: 'Busiest methods' })).toBeTruthy();
        expect(view.getByText('all time')).toBeTruthy();
        expect(items).toHaveLength(8);
        expect(items.map((item) => item.querySelector('[class*="rank"]').textContent))
            .toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
        expect(rows.every(({ method }, index) => within(items[index]).getByText(method))).toBe(true);
        expect(items.map((item) => item.querySelector('[class*="count"]').textContent))
            .toEqual(['6', '6', '6', '3', '2', '2', '2', '1']);
        expect(fills[0].style.width).toBe('100%');
        expect(fills[3].style.width).toBe('50%');
    });

    it('keeps the full method name in a title attribute', () => {
        const method = 'an_extremely_long_contract_method_name_that_will_be_cut';
        const view = render(
            <BusiestMethodsCard
                methods={{ rows: [{ rank: 1, method, count: 1234 }], constructorCalls: 0 }}
            />,
        );

        expect(view.getByText(method).getAttribute('title')).toBe(method);
        expect(view.getByText('1,234')).toBeTruthy();
    });

    it('shows plural and singular constructor notes, and omits the note at zero', () => {
        const rows = [{ rank: 1, method: 'poke', count: 6 }];
        const view = render(
            <BusiestMethodsCard methods={{ rows, constructorCalls: 20 }} />,
        );

        expect(view.getByText(
            'Not counted: 20 constructor calls made at deploy time.',
        )).toBeTruthy();

        view.rerender(<BusiestMethodsCard methods={{ rows, constructorCalls: 1 }} />);
        expect(view.getByText(
            'Not counted: 1 constructor call made at deploy time.',
        )).toBeTruthy();

        view.rerender(<BusiestMethodsCard methods={{ rows, constructorCalls: 0 }} />);
        expect(view.queryByText(/Not counted:/)).toBeNull();
    });

    it('shows the unavailable and empty states while preserving an empty-state note', () => {
        const view = render(<BusiestMethodsCard methods={null} />);

        expect(view.getByText('Unavailable right now')).toBeTruthy();

        view.rerender(
            <BusiestMethodsCard methods={{ rows: [], constructorCalls: 20 }} />,
        );
        expect(view.getByText('No contract methods called yet')).toBeTruthy();
        expect(view.getByText(
            'Not counted: 20 constructor calls made at deploy time.',
        )).toBeTruthy();
    });
});
