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

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { columnsFor } from '../../src/lists/columns.js';
import {
    TOKEN_DATA_TABS,
    TOKEN_TAB_ENDPOINTS,
    TOKEN_TABS,
    TokenDataTabs,
} from '../../src/pages/token/tokenTabs.js';

const VISIBLE = ['Overview', 'Details', 'History', 'Holders', 'Mints', 'Sends', 'Issues'];
const MORE = [
    'Fees', 'Orders', 'Bridge transfers', 'Markets', 'Airdrops', 'Callbacks',
    'Destroys', 'Dispensers', 'Dispenses', 'Dividends', 'Files', 'Order matches',
    'Swaps', 'Swap matches', 'Sleeps', 'Links', 'Prices', 'Subtokens',
];

function pageClient() {
    return {
        readCount: vi.fn(async (endpoint) => ({
            total: endpoint === 'tokenHistory' ? 0 : 2,
            data: [],
        })),
        read: vi.fn(async () => []),
    };
}

function renderTabs(client) {
    return render(
        <TokenDataTabs
            coin="TDOGE"
            tick="VELVETDUCK"
            markets={[{ tick1: 'VELVETDUCK' }]}
            client={client}
            overview={<div id="token-panel">Overview panel</div>}
            details={<div id="token-panel">Details panel</div>}
        />,
    );
}

function clipTabs(view, width = 700) {
    const tabs = view.getAllByRole('tab');
    const strip = tabs[0].parentElement.parentElement;
    Object.defineProperty(strip, 'clientWidth', { configurable: true, value: width });
    tabs.forEach((tab, index) => {
        Object.defineProperties(tab, {
            offsetLeft: { configurable: true, value: index * 100 },
            offsetWidth: { configurable: true, value: 100 },
        });
    });
    fireEvent(window, new Event('resize'));
}

afterEach(cleanup);

describe('token data tabs', () => {
    it('keeps the ruled visible and More order with endpoints and columns', () => {
        expect(TOKEN_TABS.visible.map(({ label }) => label)).toEqual(VISIBLE);
        expect(TOKEN_TABS.more.map(({ label }) => label)).toEqual(MORE);

        const listTabs = [...TOKEN_DATA_TABS.visible, ...TOKEN_DATA_TABS.more]
            .filter(({ endpoint }) => endpoint);
        expect(listTabs).toHaveLength(23);
        for (const tab of listTabs) {
            expect(tab.endpoint).toBe(TOKEN_TAB_ENDPOINTS[tab.key]);
            expect(tab.columns).toBe(columnsFor('token', tab.key));
            expect(tab.columns.length).toBeGreaterThan(0);
        }
    });

    it('reads five counts on load and seventeen when More first opens', async () => {
        const client = pageClient();
        const view = renderTabs(client);

        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(5));
        expect(client.readCount.mock.calls.map(([endpoint]) => endpoint)).toEqual([
            'tokenHistory',
            'tokenHolders',
            'tokenMints',
            'tokenSends',
            'tokenIssues',
        ]);

        clipTabs(view);
        fireEvent.click(screen.getByRole('button', { name: /More/ }));
        await waitFor(() => {
            expect(client.readCount).toHaveBeenCalledTimes(21);
            expect(client.read).toHaveBeenCalledTimes(1);
        });
        expect(within(screen.getByRole('menu', { name: 'More tabs' }))
            .getAllByRole('menuitem').map((item) => item.textContent)).toEqual(MORE);

        fireEvent.click(screen.getByRole('button', { name: /More/ }));
        fireEvent.click(screen.getByRole('button', { name: /More/ }));
        expect(client.readCount).toHaveBeenCalledTimes(21);
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('dims a tab whose count is zero', async () => {
        const client = pageClient();
        renderTabs(client);

        const history = screen.getByRole('tab', { name: 'History' });
        const holders = screen.getByRole('tab', { name: 'Holders' });
        await waitFor(() => {
            expect(history.querySelector('[class*="dimmed"]')).toBeTruthy();
            expect(holders.querySelector('[class*="dimmed"]')).toBeNull();
        });
        expect(history.textContent).toBe('History');
    });

    it('opens a data tab through ListTab', async () => {
        const client = pageClient();
        renderTabs(client);
        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(5));

        fireEvent.click(screen.getByRole('tab', { name: 'Holders' }));
        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'tokenHolders',
            { COIN: 'TDOGE', QUERY: 'VELVETDUCK', TICK: 'VELVETDUCK' },
            { query: { limit: 25 } },
        ));
        expect(screen.getByText('2 records')).toBeTruthy();
    });
});
