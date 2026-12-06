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
import {
    Activity, ArrowLeftRight, ChartPie, FolderOpen, LayoutDashboard,
} from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { columnsFor } from '../../src/lists/columns.js';
import {
    TOKEN_DATA_TABS,
    TOKEN_TAB_ENDPOINTS,
    TOKEN_TABS,
    TokenDataTabs,
} from '../../src/pages/token/tokenTabs.js';

const GROUPS = {
    overview: {
        group: 'overview',
        groupLabel: 'Overview',
        groupIcon: LayoutDashboard,
    },
    activity: {
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: Activity,
    },
    trading: {
        group: 'trading',
        groupLabel: 'Trading',
        groupIcon: ArrowLeftRight,
    },
    holdersSupply: {
        group: 'holders-supply',
        groupLabel: 'Holders and supply',
        groupIcon: ChartPie,
    },
    content: {
        group: 'content',
        groupLabel: 'Content',
        groupIcon: FolderOpen,
    },
};

function expectedTab(key, label, group) {
    return { key, label, ...group };
}

const VISIBLE = [
    expectedTab('overview', 'Overview', GROUPS.overview),
    expectedTab('details', 'Details', GROUPS.overview),
    expectedTab('history', 'History', GROUPS.overview),
    expectedTab('holders', 'Holders', GROUPS.holdersSupply),
    expectedTab('mints', 'Mints', GROUPS.activity),
    expectedTab('sends', 'Sends', GROUPS.activity),
    expectedTab('issues', 'Issues', GROUPS.activity),
];
const MORE = [
    expectedTab('fees', 'Fees', GROUPS.activity),
    expectedTab('orders', 'Orders', GROUPS.trading),
    expectedTab('bridge-transfers', 'Bridge transfers', GROUPS.activity),
    expectedTab('markets', 'Markets', GROUPS.trading),
    expectedTab('airdrops', 'Airdrops', GROUPS.activity),
    expectedTab('callbacks', 'Callbacks', GROUPS.activity),
    expectedTab('destroys', 'Destroys', GROUPS.activity),
    expectedTab('dispensers', 'Dispensers', GROUPS.trading),
    expectedTab('dispenses', 'Dispenses', GROUPS.trading),
    expectedTab('dividends', 'Dividends', GROUPS.holdersSupply),
    expectedTab('files', 'Files', GROUPS.content),
    expectedTab('order_matches', 'Order matches', GROUPS.trading),
    expectedTab('swaps', 'Swaps', GROUPS.trading),
    expectedTab('swap_matches', 'Swap matches', GROUPS.trading),
    expectedTab('sleeps', 'Sleeps', GROUPS.activity),
    expectedTab('links', 'Links', GROUPS.content),
    expectedTab('prices', 'Prices', GROUPS.trading),
    expectedTab('subtokens', 'Subtokens', GROUPS.holdersSupply),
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
        expect(TOKEN_TABS.visible).toEqual(VISIBLE);
        expect(TOKEN_TABS.more).toEqual(MORE);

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
        expect(within(screen.getByRole('dialog', { name: 'All sections' }))
            .getAllByRole('button').map((button) => button.querySelectorAll('span')[1].textContent)
            .sort())
            .toEqual([...VISIBLE, ...MORE].map(({ label }) => label).sort());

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
            { query: { limit: 10 } },
        ));
        expect(screen.getAllByText('2 results')).toHaveLength(2);
    });
});
