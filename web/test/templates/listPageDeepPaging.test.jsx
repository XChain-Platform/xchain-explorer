// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { chainCoins } from '../../src/shell/preferences.js';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { chainList, fakeListApi, mergedList, timedRows } from '../lists/fakeListApi.js';

const PAGE_CONFIG = {
    path: 'tokens',
    endpoint: 'tokens',
    title: 'Tokens',
    multiChain: true,
    columns: [{ label: 'Block', field: 'block_index' }, { label: 'Id', field: 'id' }],
};

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

function shownIds(column = 1) {
    const table = screen.getByRole('table');
    return within(table).getAllByRole('row').slice(1).map((row) => row.cells[column].textContent);
}

async function turn(name, label) {
    fireEvent.click(screen.getAllByRole('button', { name })[0]);
    await waitFor(() => expect(screen.getAllByText(label)).toHaveLength(2));
}

describe('ListPage paging a single chain past 100,000 rows', () => {
    it('reaches the true last page of a 121,711-row list and steps back', async () => {
        const tokens = chainList('BTC', 121711, (index) => ({ block_index: index }));
        const api = fakeListApi([tokens]);

        render(<ListPage coin="BTC" network="mainnet" path="tokens" client={{ read: api.read }} pageConfig={PAGE_CONFIG} />);
        await waitFor(() => expect(screen.getAllByText('Page 1 of 12,172')).toHaveLength(2));

        await turn('Last', 'Page 12,172 of 12,172');
        await waitFor(() => expect(shownIds()).toEqual(['BTC:121710']));
        await turn('Previous', 'Page 12,171 of 12,172');
        await waitFor(() => expect(shownIds()).toEqual(
            Array.from({ length: 10 }, (_, index) => `BTC:${121700 + index}`),
        ));
        expect(api.reads.slice(1).every(({ query }) => query.sortorder === 'asc')).toBe(true);
    });
});

describe('ListPage paging all chains', () => {
    it('walks Next, a double Next, Last and Previous on the merged order', async () => {
        const coins = chainCoins('mainnet');
        const lists = coins.map((coin, index) => chainList(coin, [2345, 4567, 3000][index], timedRows(index + 2)));
        const merged = mergedList(lists);
        const pages = Math.ceil(merged.length / 10);
        const expected = (page) => merged.slice((page - 1) * 10, page * 10);
        const api = fakeListApi(lists);

        render(<ListPage network="mainnet" path="tokens" client={{ read: api.read }} pageConfig={PAGE_CONFIG} />);
        const label = (page) => `Page ${page.toLocaleString('en-US')} of ${pages.toLocaleString('en-US')}`;
        await waitFor(() => expect(screen.getAllByText(label(1))).toHaveLength(2));
        expect(shownIds()).toEqual(expected(1));

        await turn('Next', label(2));
        await waitFor(() => expect(shownIds()).toEqual(expected(2)));

        const next = screen.getAllByRole('button', { name: 'Next' })[0];
        fireEvent.click(next);
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(shownIds()).toEqual(expected(3)));
        expect(screen.getAllByText(label(3))).toHaveLength(2);

        await turn('Last', label(pages));
        await waitFor(() => expect(shownIds()).toEqual(expected(pages)));
        await turn('Previous', label(pages - 1));
        await waitFor(() => expect(shownIds()).toEqual(expected(pages - 1)));
    });
});

describe('ListPage turning back before a page lands', () => {
    it('shows page 1 again, not a stuck loading state, after Next then First', async () => {
        const coins = chainCoins('mainnet');
        const lists = coins.map((coin, index) => chainList(coin, [2345, 4567, 3000][index], timedRows(index + 2)));
        const merged = mergedList(lists);
        const api = fakeListApi(lists);
        let hold = false;
        const pending = [];
        const read = (...args) => (hold
            ? new Promise((resolve) => { pending.push(() => resolve(api.read(...args))); })
            : api.read(...args));

        render(<ListPage network="mainnet" path="tokens" client={{ read }} pageConfig={PAGE_CONFIG} />);
        await waitFor(() => expect(shownIds()).toEqual(merged.slice(0, 10)));
        hold = true;
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        fireEvent.click(screen.getAllByRole('button', { name: 'First' })[0]);
        pending.forEach((release) => release());
        await waitFor(() => expect(screen.getByRole('table').closest('[aria-busy]')).toBeNull());
        expect(shownIds()).toEqual(merged.slice(0, 10));
        expect(screen.getAllByRole('button', { name: 'Next' })[0].disabled).toBe(false);
    });
});

describe('ListTab paging past 100,000 rows', () => {
    it('reaches the true last page of a 121,711-row tab and steps back', async () => {
        const tokens = chainList('BTC', 121711, () => ({}));
        const api = fakeListApi([tokens]);

        render(
            <ListTab
                tab={{ key: 'tokens', endpoint: 'tokens', label: 'Tokens' }}
                params={{ COIN: 'BTC' }}
                columns={[{ key: 'id', label: 'Id' }]}
                client={{ read: api.read }}
            />,
        );
        await waitFor(() => expect(screen.getAllByText('Page 1 of 12,172')).toHaveLength(2));
        expect(api.reads[0].query).toEqual({ limit: 10 });

        await turn('Last', 'Page 12,172 of 12,172');
        await waitFor(() => expect(shownIds(0)).toEqual(['BTC:121710']));
        await turn('Previous', 'Page 12,171 of 12,172');
        await waitFor(() => expect(shownIds(0)).toHaveLength(10));
        expect(shownIds(0)[0]).toBe('BTC:121700');
        expect(api.reads.length).toBeLessThanOrEqual(5);
    });
});
