// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { TabBar } from '../../src/parts/TabBar.jsx';
import { chainCoins, setPreference } from '../../src/shell/preferences.js';
import { useUrlTab } from '../../src/shell/urlState.js';
import { DetailPage } from '../../src/templates/DetailPage.jsx';
import { configs } from '../../src/templates/details/consensus.js';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { schemaFixture } from '../helpers/schemaFixture.js';
import { chainList, fakeListApi, mergedList, timedRows } from '../lists/fakeListApi.js';

const BLOCKS = {
    path: 'blocks',
    endpoint: 'blocks',
    title: 'Blocks',
    multiChain: true,
    columns: [{ label: 'Block', field: 'block_index' }, { label: 'Id', field: 'id' }],
};

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/BTC/blocks');
});

afterEach(cleanup);

function shownIds(column = 1) {
    const table = screen.getByRole('table');
    return within(table).getAllByRole('row').slice(1).map((row) => row.cells[column].textContent);
}

const ids = (coin, from, count = 10) => Array.from({ length: count }, (_, i) => `${coin}:${from + i}`);
const label = (page, pages) => `Page ${page.toLocaleString('en-US')} of ${pages.toLocaleString('en-US')}`;
const query = () => Object.fromEntries(new URLSearchParams(window.location.search));

async function shows(text) {
    await waitFor(() => expect(screen.getAllByText(text)).toHaveLength(2));
}

async function traverse(step) {
    await act(async () => {
        window.history.go(step);
        await new Promise((resolve) => { window.addEventListener('popstate', resolve, { once: true }); });
    });
}

function blocks(coin, total) {
    return chainList(coin, total, (index) => ({ block_index: total - index }), { key: 'block_index' });
}

describe('a list page kept in the URL', () => {
    it('reloads on its page, and Back and Forward step through page turns', async () => {
        const api = fakeListApi([blocks('BTC', 121711)]);
        const open = () => render(
            <ListPage coin="BTC" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />,
        );
        open();
        await shows(label(1, 12172));
        const entries = window.history.length;

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(2, 12172));
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(3, 12172));
        expect(query()).toMatchObject({ page: '3' });
        expect(window.history.length).toBe(entries + 2);

        await traverse(-1);
        await shows(label(2, 12172));
        expect(shownIds()).toEqual(ids('BTC', 10));
        await traverse(1);
        await shows(label(3, 12172));
        expect(window.history.length).toBe(entries + 2);

        cleanup();
        const before = api.reads.length;
        open();
        await shows(label(3, 12172));
        expect(shownIds()).toEqual(ids('BTC', 20));
        expect(api.reads.length - before).toBe(1);
    });

    it('reloads a page deep in the middle of a keyset list with one read', async () => {
        const api = fakeListApi([blocks('DOGE', 251551)]);
        window.history.replaceState(null, '', '/DOGE/blocks');
        render(<ListPage coin="DOGE" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 25156));
        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        await shows(label(25156, 25156));

        cleanup();
        window.history.replaceState(null, '', `/DOGE/blocks?page=15000&rows=10&at=${251551 - 149990}`);
        const before = api.reads.length;
        render(<ListPage coin="DOGE" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(15000, 25156));
        expect(shownIds()).toEqual(ids('DOGE', 149990));
        expect(api.reads.length - before).toBe(1);
        expect(api.reads.at(-1).query).toEqual({ limit: 10, before: 251551 - 149990 + 1 });

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(15001, 25156));
        expect(shownIds()).toEqual(ids('DOGE', 150000));
        expect(query()).toMatchObject({ page: '15001', at: String(251551 - 150000) });
    });

    it('keeps an all-chains page and its cursor across reload, Back and Forward', async () => {
        const coins = chainCoins('mainnet');
        const lists = coins.map((coin, index) => chainList(coin, [2345, 4567, 3000][index], timedRows(index + 2)));
        const merged = mergedList(lists);
        const pages = Math.ceil(merged.length / 10);
        const expected = (page) => merged.slice((page - 1) * 10, page * 10);
        const api = fakeListApi(lists);
        window.history.replaceState(null, '', '/blocks');
        const open = () => render(<ListPage network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        open();
        await shows(label(1, pages));
        for (const page of [2, 3, 4]) {
            fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
            await shows(label(page, pages));
        }
        expect(query().cursor).toMatch(/^[0-9a-z.]+(_[0-9a-z.]+){2}$/);

        await traverse(-1);
        await shows(label(3, pages));
        expect(shownIds()).toEqual(expected(3));
        await traverse(1);
        await shows(label(4, pages));
        expect(shownIds()).toEqual(expected(4));

        cleanup();
        const before = api.reads.length;
        open();
        await shows(label(4, pages));
        expect(shownIds()).toEqual(expected(4));
        expect(api.reads.length - before).toBe(coins.length);
    });

    it('opens page 1 when a typed URL names a middle page it has no key for', async () => {
        const api = fakeListApi([blocks('DOGE', 251551)]);
        window.history.replaceState(null, '', '/DOGE/blocks?page=15000&rows=10');
        render(<ListPage coin="DOGE" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 25156));
        expect(shownIds()).toEqual(ids('DOGE', 0));
        expect(query().page).toBeUndefined();
    });

    it('resets to page 1 when rows per page change', async () => {
        const api = fakeListApi([blocks('BTC', 500)]);
        render(<ListPage coin="BTC" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 50));
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(2, 50));
        act(() => { setPreference('rows', 20); });
        await waitFor(() => expect(query().page).toBeUndefined());
    });
});

// The Settings overlay pushes a history entry and closes with history.back(),
// so a rows change lands while the entry for the old page is popped back to.
async function changeRowsThroughOverlay(rows) {
    window.history.pushState(null, '', window.location.href);
    act(() => { setPreference('rows', rows); });
    await traverse(-1);
}

async function nextTimes(count, pages) {
    for (let page = 2; page <= count + 1; page += 1) {
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(page, pages));
    }
}

describe('URL page state across a rows-per-page change (review repros)', () => {
    it('lands a short list on page 1 with every row after a rows change on page 3', async () => {
        const api = fakeListApi([blocks('TBTC', 32)]);
        window.history.replaceState(null, '', '/TBTC/blocks');
        render(<ListPage coin="TBTC" network="testnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 4));
        await nextTimes(2, 4);
        await changeRowsThroughOverlay(50);
        await shows(label(1, 1));
        expect(shownIds()).toEqual(ids('TBTC', 0, 32));
        expect(query()).toEqual({});
        expect(screen.getAllByRole('button', { name: 'Next' })[0].disabled).toBe(true);
    });

    it('lands a long list on page 1 at the new size after a rows change on page 3', async () => {
        const api = fakeListApi([blocks('BTC', 121711)]);
        render(<ListPage coin="BTC" network="mainnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 12172));
        await nextTimes(2, 12172);
        await changeRowsThroughOverlay(50);
        await shows(label(1, 2435));
        expect(shownIds()).toEqual(ids('BTC', 0, 50));
        expect(query()).toEqual({});
    });

    it('drops an all-chains cursor written at another size', async () => {
        const coins = chainCoins('testnet');
        const lists = coins.map((coin, index) => chainList(coin, [32, 61, 40][index], timedRows(index + 2)));
        const merged = mergedList(lists);
        const api = fakeListApi(lists);
        window.history.replaceState(null, '', '/testnet/blocks');
        render(<ListPage network="testnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 14));
        await nextTimes(2, 14);
        expect(query()).toMatchObject({ page: '3', rows: '10' });
        await changeRowsThroughOverlay(50);
        await shows(label(1, 3));
        expect(shownIds()).toEqual(merged.slice(0, 50));
        expect(query()).toEqual({});
    });

    it('clamps a typed page past the end to the last page', async () => {
        const api = fakeListApi([blocks('TBTC', 32)]);
        window.history.replaceState(null, '', '/TBTC/blocks?page=99999&rows=10');
        render(<ListPage coin="TBTC" network="testnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(4, 4));
        expect(shownIds()).toEqual(ids('TBTC', 30, 2));
        expect(query()).toMatchObject({ page: '4', rows: '10' });
        expect(screen.getAllByRole('button', { name: 'Previous' })[0].disabled).toBe(false);
    });

    it('opens page 1 for a bookmarked page written at another size', async () => {
        const api = fakeListApi([blocks('TBTC', 32)]);
        setPreference('rows', 50);
        window.history.replaceState(null, '', '/TBTC/blocks?page=4&rows=10');
        render(<ListPage coin="TBTC" network="testnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(1, 1));
        expect(shownIds()).toEqual(ids('TBTC', 0, 32));
        expect(query()).toEqual({});
    });

    it('clamps an all-chains cursor past the end to the true last page', async () => {
        const coins = chainCoins('testnet');
        const totals = [32, 61, 40];
        const lists = coins.map((coin, index) => chainList(coin, totals[index], timedRows(index + 2)));
        const merged = mergedList(lists);
        const cursor = totals.map((total) => [total, 0, total].map((v) => v.toString(36)).join('.')).join('_');
        const api = fakeListApi(lists);
        window.history.replaceState(null, '', `/testnet/blocks?page=99&rows=10&cursor=${cursor}`);
        render(<ListPage network="testnet" path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />);
        await shows(label(14, 14));
        expect(shownIds()).toEqual(merged.slice(130));
    });
});

function TabbedList({ client }) {
    const tabs = [
        { key: 'blocks', label: 'Blocks', endpoint: 'blocks' },
        { key: 'other', label: 'Other', endpoint: 'blocks', query: { sortorder: 'desc' } },
    ];
    const [selected, select] = useUrlTab('blocks', tabs.map(({ key }) => key));
    const tab = tabs.find(({ key }) => key === selected);
    return (
        <>
            <TabBar id="t" panelId="p" items={tabs} value={selected} onChange={select} />
            <ListTab id="p" tab={tab} params={{ COIN: 'BTC' }} columns={[{ key: 'id', label: 'Id' }]} client={client} />
        </>
    );
}

describe('a detail tab kept in the URL', () => {
    it('reloads on its tab page, and Back and Forward step through tab pages and tabs', async () => {
        const api = fakeListApi([blocks('BTC', 300)]);
        window.history.replaceState(null, '', '/BTC/address/x');
        const open = () => render(<TabbedList client={{ read: api.read }} />);
        open();
        await shows(label(1, 30));
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(2, 30));
        fireEvent.click(screen.getByRole('tab', { name: /Other/ }));
        await shows(label(1, 30));
        expect(query()).toEqual({ tab: 'other' });

        await traverse(-1);
        await shows(label(2, 30));
        expect(screen.getByRole('tab', { name: /Blocks/ }).getAttribute('aria-selected')).toBe('true');
        expect(shownIds(0)).toEqual(ids('BTC', 10));
        await traverse(-1);
        await shows(label(1, 30));
        await traverse(2);
        await shows(label(1, 30));
        expect(screen.getByRole('tab', { name: /Other/ }).getAttribute('aria-selected')).toBe('true');

        await traverse(-1);
        await shows(label(2, 30));
        cleanup();
        const before = api.reads.length;
        open();
        await shows(label(2, 30));
        expect(shownIds(0)).toEqual(ids('BTC', 10));
        expect(api.reads.length - before).toBe(1);
    });

    it('goes to page 1 after a rows change, so the next Next skips no rows', async () => {
        const api = fakeListApi([blocks('BTC', 300)]);
        window.history.replaceState(null, '', '/BTC/address/x');
        render(<TabbedList client={{ read: api.read }} />);
        await shows(label(1, 30));
        await nextTimes(2, 30);
        expect(shownIds(0)).toEqual(ids('BTC', 20));
        await changeRowsThroughOverlay(20);
        await shows(label(1, 15));
        expect(query()).toEqual({});
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await shows(label(2, 15));
        expect(shownIds(0)).toEqual(ids('BTC', 20, 20));
    });

    it('clamps a tab page past the end to its last page', async () => {
        const api = fakeListApi([blocks('BTC', 32)]);
        window.history.replaceState(null, '', '/BTC/address/x?page=50&rows=10');
        render(<TabbedList client={{ read: api.read }} />);
        await shows(label(4, 4));
        expect(shownIds(0)).toEqual(ids('BTC', 30, 2));
    });

    it('shows the first tab when the URL names a tab the page does not have', async () => {
        const api = fakeListApi([blocks('BTC', 300)]);
        window.history.replaceState(null, '', '/BTC/address/x?tab=bogus');
        render(<TabbedList client={{ read: api.read }} />);
        await shows(label(1, 30));
        expect(screen.getByRole('tab', { name: /Blocks/ }).getAttribute('aria-selected')).toBe('true');
    });

    it('keeps a detail page tab across reload, Back and Forward', async () => {
        const pageConfig = configs.find(({ type }) => type === 'checkpoint');
        const detail = schemaFixture('checkpoint', { block_index: 2003, chain: 'BTC', network: 'testnet' });
        const client = { read: vi.fn((endpoint) => Promise.resolve(endpoint === 'checkpoint' ? detail : { checkpoints: [], count: 0 })) };
        window.history.replaceState(null, '', '/TBTC/checkpoint/2003');
        const open = () => render(
            <DetailPage client={client} coin="TBTC" pageConfig={pageConfig} query="2003" type="checkpoint" />,
        );
        const selected = () => screen.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent;
        open();
        await screen.findAllByRole('tab');
        const first = selected();
        fireEvent.click(screen.getByRole('tab', { name: /Fingerprints/ }));
        expect(selected()).toMatch(/Fingerprints/);
        const named = query().tab;
        expect(named).toBeTruthy();

        await traverse(-1);
        expect(selected()).toBe(first);
        await traverse(1);
        expect(selected()).toMatch(/Fingerprints/);

        cleanup();
        open();
        await screen.findAllByRole('tab');
        expect(selected()).toMatch(/Fingerprints/);
        expect(query().tab).toBe(named);
    });
});
