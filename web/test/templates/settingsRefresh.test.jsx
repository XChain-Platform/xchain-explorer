// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { ago } from '../../src/parts/format.js';
import { setPreference } from '../../src/shell/preferences.js';
import { Router } from '../../src/shell/Router.jsx';
import { ListPage } from '../../src/templates/ListPage.jsx';
import { chainList, fakeListApi } from '../lists/fakeListApi.js';

// Settings changes re-render the page as on develop: Rows goes to page 1, a
// display setting such as Time re-renders in place and keeps the page.
const START = 1767225600;
const config = { defaultNetwork: 'mainnet', legacyBase: 'https://explorer.xchain.io' };
const mounts = { count: 0 };

function counted(Page) {
    return function CountedRoute(props) {
        useEffect(() => { mounts.count += 1; }, []);
        return <Page {...props} />;
    };
}

function blocks(total) {
    return chainList('BTC', total, (index) => ({ block_index: total - index, timestamp: START - index * 60 }));
}

const label = (page, pages) => `Page ${page.toLocaleString('en-US')} of ${pages.toLocaleString('en-US')}`;

async function shows(text) {
    await waitFor(() => expect(screen.getAllByText(text)).toHaveLength(2));
}

async function next(page, pages) {
    fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
    await shows(label(page, pages));
}

function firstRow() {
    const table = screen.getByRole('table');
    return [...within(table).getAllByRole('row')[1].cells].map((cell) => cell.textContent);
}

function openRouter(path, routes) {
    window.history.replaceState(null, '', path);
    render(<Router config={config} routes={routes} />);
}

beforeEach(() => {
    window.localStorage.clear();
    mounts.count = 0;
});

afterEach(cleanup);

describe('a settings change on a list page', () => {
    function listRoutes(api) {
        const BLOCKS = {
            path: 'blocks',
            endpoint: 'blocks',
            title: 'Blocks',
            columns: [
                { label: 'Id', field: 'id' },
                { label: 'Time', field: 'timestamp', format: 'ago' },
            ],
        };
        return {
            list: counted(({ coin, network }) => (
                <ListPage coin={coin} network={network} path="blocks" client={{ read: api.read }} pageConfig={BLOCKS} />
            )),
        };
    }

    it('re-renders Time in place on the same page, and a Rows change goes to page 1', async () => {
        const api = fakeListApi([blocks(300)]);
        openRouter('/BTC/blocks', listRoutes(api));
        await shows(label(1, 30));
        await next(2, 30);
        await next(3, 30);
        const mounted = mounts.count;

        await act(async () => {
            window.history.back();
            await new Promise((resolve) => { window.addEventListener('popstate', resolve, { once: true }); });
        });
        await shows(label(2, 30));
        expect(mounts.count).toBe(mounted);
        await next(3, 30);

        act(() => { setPreference('time', 'utc'); });
        await waitFor(() => expect(firstRow()).toEqual(['BTC:20', ago(START - 20 * 60)]));
        expect(firstRow()[1]).toMatch(/ UTC$/);
        expect(screen.getAllByText(label(3, 30))).toHaveLength(2);

        act(() => { setPreference('rows', 20); });
        await shows(label(1, 15));
        expect(firstRow()[0]).toBe('BTC:0');
        expect(window.location.search).toBe('');
    });
});

describe('a settings change on a detail tab', () => {
    function tabRoutes(api) {
        const tab = { key: 'blocks', label: 'Blocks', endpoint: 'blocks' };
        const columns = [
            { key: 'id', label: 'Id' },
            { key: 'time', label: 'Time', render: (row) => ago(row.timestamp) },
        ];
        return {
            address: counted(() => (
                <ListTab tab={tab} params={{ COIN: 'BTC' }} columns={columns} client={{ read: api.read }} />
            )),
        };
    }

    it('re-renders Time in place on the same tab page, and a Rows change goes to page 1', async () => {
        const api = fakeListApi([blocks(300)]);
        openRouter('/BTC/address/1abc', tabRoutes(api));
        await shows(label(1, 30));
        await next(2, 30);
        await next(3, 30);

        act(() => { setPreference('time', 'utc'); });
        await waitFor(() => expect(firstRow()[1]).toMatch(/ UTC$/));
        expect(firstRow()[0]).toBe('BTC:20');
        expect(screen.getAllByText(label(3, 30))).toHaveLength(2);

        act(() => { setPreference('rows', 20); });
        await shows(label(1, 15));
        expect(firstRow()[0]).toBe('BTC:0');
        await next(2, 15);
        expect(firstRow()[0]).toBe('BTC:20');
    });
});
