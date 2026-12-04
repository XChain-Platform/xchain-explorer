// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import buttonStyles from '@xchain-wallet/core/ui/Button.module.css';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { PagingBar } from '../../src/lists/PagingBar.jsx';

afterEach(cleanup);

const stylesheet = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../src/lists/listTab.module.css'),
    'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

function declarationsFor(selector) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .find(([, candidate]) => candidate.trim() === selector)?.[2] ?? '';
}

describe('ListTab pager', () => {
    it('shows result text by default and keeps it out when disabled', () => {
        const state = { page: 1, pages: 2, hasPrev: false, hasNext: true };
        const { rerender } = render(
            <PagingBar state={state} total={1} onPage={() => {}} />,
        );

        expect(screen.getByText('1 result')).toBeTruthy();

        rerender(
            <PagingBar state={state} total={1} onPage={() => {}} results={false} />,
        );

        expect(screen.queryByText('1 result')).toBeNull();
        expect(screen.getByRole('navigation', { name: 'List pages' })).toBeTruthy();
    });

    it('styles pager controls as bare 22px chevrons', () => {
        const button = declarationsFor('.pageButton');
        const icon = declarationsFor('.pageButton svg');

        expect(button).toMatch(/border:\s*0\s*;/);
        expect(button).toMatch(/--xc-button-hover-border:\s*transparent\s*;/);
        expect(button).toMatch(/--xc-icon-size:\s*22px\s*;/);
        expect(icon).toMatch(/width:\s*22px\s*;/);
        expect(icon).toMatch(/height:\s*22px\s*;/);
    });

    it('formats large page numbers with thousands separators', () => {
        const state = { page: 1200, pages: 21325, hasPrev: true, hasNext: true };

        render(<PagingBar state={state} total={0} onPage={() => {}} />);

        expect(screen.getByText('Page 1,200 of 21,325')).toBeTruthy();
    });

    it('renders paired icon pagers and reaches both ends', async () => {
        const client = {
            read: vi.fn((_endpoint, _params, options) => Promise.resolve({
                total: 437,
                data: [[options.query.page ?? 1]],
            })),
        };

        render(
            <ListTab
                client={client}
                params={{ COIN: 'TBTC' }}
                columns={[{ label: 'Value' }]}
                tab={{ key: 'credits', label: 'Credits', endpoint: 'addressCredits' }}
            />,
        );

        await screen.findAllByText('437 results');
        expect(screen.getAllByRole('navigation', { name: 'List pages' })).toHaveLength(2);
        expect(screen.getAllByText('437 results')).toHaveLength(2);
        expect(screen.queryByText('Credits')).toBeNull();

        for (const name of ['First', 'Previous']) {
            const buttons = screen.getAllByRole('button', { name });
            expect(buttons).toHaveLength(2);
            buttons.forEach((button) => expect(button.disabled).toBe(true));
        }

        const pagerButtons = screen.getAllByRole('navigation', { name: 'List pages' })
            .flatMap((navigation) => [...navigation.querySelectorAll('button')]);
        expect(pagerButtons).toHaveLength(8);
        pagerButtons.forEach((button) => {
            expect(button.classList.contains(buttonStyles.secondary)).toBe(true);
            expect(button.classList.contains(buttonStyles.ghost)).toBe(false);
            expect(button.querySelector('svg')).toBeTruthy();
            expect(button.textContent).toBe('');
        });

        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        await waitFor(() => expect(client.read).toHaveBeenNthCalledWith(
            2,
            'addressCredits',
            { COIN: 'TBTC' },
            { query: { limit: 10, page: 44 } },
        ));
        expect(screen.getAllByText('Page 44 of 44')).toHaveLength(2);
        for (const name of ['Next', 'Last']) {
            screen.getAllByRole('button', { name })
                .forEach((button) => expect(button.disabled).toBe(true));
        }

        fireEvent.click(screen.getAllByRole('button', { name: 'First' })[0]);
        await waitFor(() => expect(client.read).toHaveBeenNthCalledWith(
            3,
            'addressCredits',
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        ));
        expect(screen.getAllByText('Page 1 of 44')).toHaveLength(2);
    });
});
