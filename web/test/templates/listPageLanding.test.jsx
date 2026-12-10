// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../src/templates/ListPage.jsx';

const baseConfig = {
    path: 'records',
    endpoint: 'records',
    title: 'Records',
    columns: [{ label: 'Name', field: 'name' }],
};

function fixtureClient() {
    return {
        read: vi.fn().mockResolvedValue({ data: [{ name: 'Row' }], total: 1 }),
    };
}

function LandingActions({ data, error, network, coin, coins }) {
    return (
        <button type="button">
            {data?.label ?? error?.message ?? 'Loading'}:{network}:{coin ?? 'all'}:{coins.length}
        </button>
    );
}

function LandingBody({ data, error }) {
    return <section data-testid="landing-body">{data?.label ?? error?.message ?? 'Loading'}</section>;
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('ListPage landing slot', () => {
    it('keeps the existing list markup and read when landing is absent', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="records"
                client={client}
                pageConfig={baseConfig}
            />,
        );

        await screen.findByRole('table');
        expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read).toHaveBeenCalledWith(
            'records',
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby'))
            .toBe('list-page-title');
    });

    it('loads and renders landing sections once for each network or chain key', async () => {
        const client = fixtureClient();
        const load = vi.fn()
            .mockResolvedValueOnce({ label: 'Network landing' })
            .mockResolvedValueOnce({ label: 'Chain landing' });
        const listSub = vi.fn(({ coin, network, coins }) => (
            `${coin ?? 'all'} ${network} ${coins.join(',')}`
        ));
        const pageConfig = {
            ...baseConfig,
            multiChain: true,
            landing: {
                load,
                Actions: LandingActions,
                Body: LandingBody,
                listTitle: 'Available records',
                listSub,
            },
        };
        const view = render(
            <ListPage
                network="testnet"
                path="records"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByText('Network landing', { selector: 'section' })).toBeTruthy();
        expect(load).toHaveBeenCalledTimes(1);
        expect(load).toHaveBeenNthCalledWith(1, {
            client,
            network: 'testnet',
            coin: null,
            coins: ['TBTC', 'TDOGE', 'TLTC'],
        });
        const action = screen.getByRole('button', {
            name: 'Network landing:testnet:all:3',
        });
        expect(within(action.closest('header')).getByText('Records')).toBeTruthy();
        const body = screen.getByTestId('landing-body');
        const heading = screen.getByRole('heading', { level: 2, name: 'Available records' });
        expect(body.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(screen.getByText('all testnet TBTC,TDOGE,TLTC')).toBeTruthy();
        expect(listSub).toHaveBeenCalledWith({
            coin: null,
            network: 'testnet',
            coins: ['TBTC', 'TDOGE', 'TLTC'],
            data: { label: 'Network landing' },
            error: null,
        });
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby'))
            .toBe('list-section-title');

        view.rerender(
            <ListPage
                coin="RBTC"
                path="records"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
        expect(load).toHaveBeenNthCalledWith(2, {
            client,
            network: 'regtest',
            coin: 'RBTC',
            coins: ['RBTC'],
        });
        expect(await screen.findByRole('button', {
            name: 'Chain landing:regtest:RBTC:1',
        })).toBeTruthy();
    });

    it('passes a landing rejection to the body without hiding the list', async () => {
        const client = fixtureClient();
        const failure = new Error('Landing unavailable');
        const pageConfig = {
            ...baseConfig,
            landing: {
                load: vi.fn().mockRejectedValue(failure),
                Actions: LandingActions,
                Body: LandingBody,
                listTitle: 'Available records',
                listSub: 'Latest records',
            },
        };

        render(
            <ListPage
                coin="TBTC"
                path="records"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByText('Landing unavailable', { selector: 'section' })).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.getByRole('cell', { name: 'Row' })).toBeTruthy();
        expect(screen.getByText('Latest records')).toBeTruthy();
    });

    it('renders no header control when landing actions are absent', async () => {
        const pageConfig = {
            ...baseConfig,
            landing: {
                load: vi.fn().mockResolvedValue({ label: 'Ready' }),
                Body: LandingBody,
                listTitle: 'Available records',
            },
        };

        render(
            <ListPage
                coin="TBTC"
                path="records"
                client={fixtureClient()}
                pageConfig={pageConfig}
            />,
        );

        await screen.findByRole('table');
        const header = screen.getByText('Records').closest('header');
        expect(within(header).queryByRole('button')).toBeNull();
    });

    it('renders the heading and list when the landing body is absent', async () => {
        const pageConfig = {
            ...baseConfig,
            landing: {
                load: vi.fn().mockResolvedValue({ label: 'Ready' }),
                Actions: LandingActions,
                listTitle: 'Available records',
            },
        };

        render(
            <ListPage
                coin="TBTC"
                path="records"
                client={fixtureClient()}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', {
            level: 2,
            name: 'Available records',
        })).toBeTruthy();
        expect(screen.queryByTestId('landing-body')).toBeNull();
        expect(screen.getByRole('table')).toBeTruthy();
    });

    it('labels the list by the page title when the landing title is null', async () => {
        const pageConfig = {
            ...baseConfig,
            landing: {
                load: vi.fn().mockResolvedValue({ label: 'Ready' }),
                Actions: LandingActions,
                Body: LandingBody,
                listTitle: null,
                listSub: 'Latest records',
            },
        };

        render(
            <ListPage
                coin="TBTC"
                path="records"
                client={fixtureClient()}
                pageConfig={pageConfig}
            />,
        );

        await screen.findByRole('table');
        expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
        expect(screen.queryByText('Latest records')).toBeNull();
        expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby'))
            .toBe('list-page-title');
    });

    it('passes loading and loaded state to a functional list subtitle', async () => {
        let resolveLanding;
        const load = vi.fn(() => new Promise((resolve) => {
            resolveLanding = resolve;
        }));
        const listSub = vi.fn(({ data }) => data?.label ?? 'Landing loading');
        const pageConfig = {
            ...baseConfig,
            landing: {
                load,
                listTitle: 'Available records',
                listSub,
            },
        };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="records"
                client={fixtureClient()}
                pageConfig={pageConfig}
            />,
        );

        expect(screen.getByText('Landing loading')).toBeTruthy();
        expect(listSub).toHaveBeenNthCalledWith(1, {
            coin: 'TBTC',
            network: 'testnet',
            coins: ['TBTC'],
            data: null,
            error: null,
        });

        resolveLanding({ label: 'Landing loaded' });

        expect(await screen.findByText('Landing loaded')).toBeTruthy();
        expect(listSub).toHaveBeenLastCalledWith({
            coin: 'TBTC',
            network: 'testnet',
            coins: ['TBTC'],
            data: { label: 'Landing loaded' },
            error: null,
        });
    });
});
