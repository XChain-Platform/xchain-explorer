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
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    DispensersActions,
    DispensersBody,
    dispensersSub,
    loadDispensersLanding,
} from '../../../src/pages/dispensers/DispensersLanding.jsx';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/dispensers.js';
import fixture from '../../fixtures/dispenserSummary.json';

const COINS = ['TBTC', 'TDOGE', 'TLTC'];
const dispensersConfig = configs.find(({ path }) => path === 'dispensers');
const LIST_ROW = {
    block_index: 68080200,
    timestamp: 1764000000,
    source: 'nSourceAddressExample',
    give_amount: '1',
    give_tick: 'MGRTEST',
    give_coin: null,
    get_amount: '1',
    get_tick: null,
    get_coin: 'DOGE',
};

function clientFromFixture({ failed = [] } = {}) {
    return {
        read: vi.fn(async (endpoint, variables) => {
            if (endpoint === 'dispenserStats') {
                if (failed.includes(variables.COIN)) throw new Error(`${variables.COIN} offline`);
                return fixture[variables.COIN];
            }
            if (endpoint === 'dispensers') return { data: [LIST_ROW], total: 1 };
            throw new Error(`Unexpected endpoint ${endpoint}`);
        }),
    };
}

function statsReads(client) {
    return client.read.mock.calls.filter(([endpoint]) => endpoint === 'dispenserStats');
}

function expectBefore(left, right) {
    expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
}

function expectCounting(title) {
    const heading = screen.getByRole('heading', { name: title });
    expect(within(heading.closest('section')).getByText('Still counting')).toBeTruthy();
}

function expectNetworkCards() {
    expect(screen.getAllByRole('group', { name: /summary$/ })).toHaveLength(3);
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('loadDispensersLanding', () => {
    it('reads every coin once in parallel and merges the loaded summaries', async () => {
        const resolvers = new Map();
        const client = {
            read: vi.fn((_endpoint, { COIN }) => new Promise((resolve) => {
                resolvers.set(COIN, resolve);
            })),
        };
        const loading = loadDispensersLanding({ client, coins: COINS });

        expect(client.read.mock.calls).toEqual(COINS.map((coin) => [
            'dispenserStats', { COIN: coin },
        ]));
        for (const coin of COINS) resolvers.get(coin)(fixture[coin]);

        const result = await loading;
        expect(result.chains.map(({ coin }) => coin)).toEqual(COINS);
        expect(result.merged.dispensers.total).toBe(31);
    });

    it('keeps failed chains in the result and never rejects', async () => {
        const client = clientFromFixture({ failed: ['TLTC'] });
        const result = await loadDispensersLanding({ client, coins: COINS });

        expect(result.chains[2].summary).toBeNull();
        expect(result.chains[2].error.message).toBe('TLTC offline');
        expect(result.merged.dispensers.total).toBe(28);
    });
});

describe('Dispensers landing view', () => {
    it('renders the network layout, pill counts, list subtitle and table in order', async () => {
        const client = clientFromFixture();
        render(
            <ListPage
                network="testnet"
                path="dispensers"
                client={client}
                pageConfig={dispensersConfig}
            />,
        );

        const listHeading = await screen.findByRole('heading', {
            level: 2,
            name: 'All dispensers',
        });
        expect(screen.getByText(
            '31 dispensers, newest first, every chain merged; the chain filter above narrows it',
        )).toBeTruthy();
        const pills = screen.getByRole('navigation', { name: 'Chain filter' });
        expect(within(pills).getByRole('link', { name: 'All chains 31' })).toBeTruthy();
        expect(within(pills).getByRole('link', { name: 'Bitcoin 2' })).toBeTruthy();
        expect(within(pills).getByRole('link', { name: 'Litecoin 3' })).toBeTruthy();
        expect(within(pills).getByRole('link', { name: 'Dogecoin 26' })).toBeTruthy();

        const weekly = screen.getByRole('heading', { name: 'Dispenses per week' });
        const status = screen.getByRole('heading', { name: 'Status' });
        const runway = screen.getByRole('heading', { name: 'Expiry runway' });
        const leaderboard = screen.getByRole('heading', { name: 'Leaderboard' });
        const records = screen.getByRole('heading', { name: 'Notable records' });
        expectBefore(weekly, status);
        expectBefore(status, runway);
        expectBefore(runway, leaderboard);
        expectBefore(leaderboard, records);
        expectBefore(records, listHeading);
        const tables = await screen.findAllByRole('table');
        expect(within(tables.at(-1)).getByRole('columnheader', { name: 'Block' })).toBeTruthy();

        fireEvent.click(screen.getByRole('tab', { name: 'New' }));
        fireEvent.click(screen.getByRole('button', { name: 'All time' }));
        fireEvent.click(screen.getByRole('tab', { name: 'Nearly sold out' }));
        expect(statsReads(client)).toHaveLength(3);
        expect(statsReads(client).map(([, { COIN }]) => COIN).sort()).toEqual([...COINS].sort());
    });

    it('shows a failed chain card while rendering the summaries that loaded', async () => {
        const client = clientFromFixture({ failed: ['TLTC'] });
        const data = await loadDispensersLanding({ client, coins: COINS });
        render(<DispensersBody data={data} error={null} />);

        expect(screen.getByText("Could not load this chain's summary.")).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Dispenses per week' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeTruthy();
        expect(dispensersSub({ coin: null, data })).toBe(
            'Newest first, every chain merged; the chain filter above narrows it',
        );
    });

    it('shows the unavailable line when every chain fails', async () => {
        const client = clientFromFixture({ failed: COINS });
        const data = await loadDispensersLanding({ client, coins: COINS });
        render(<DispensersBody data={data} error={null} />);

        expect(data.merged).toBeNull();
        expect(screen.getByText('Dispenser summary unavailable.')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Leaderboard' })).toBeNull();
    });

    it('renders one chain without pill counts and uses that chain alone', async () => {
        const client = clientFromFixture();
        render(
            <ListPage
                coin="TDOGE"
                network="testnet"
                path="dispensers"
                client={client}
                pageConfig={dispensersConfig}
            />,
        );

        expect(await screen.findByText('26 dispensers, newest first')).toBeTruthy();
        const pills = screen.getByRole('navigation', { name: 'Chain filter' });
        expect(within(pills).getByRole('link', { name: 'Dogecoin' })
            .getAttribute('aria-current')).toBe('page');
        expect(within(pills).queryByText('26')).toBeNull();
        expect(screen.getAllByRole('group', { name: /summary$/ })).toHaveLength(1);
        expect(screen.getByRole('group', { name: 'Dogecoin summary' })).toBeTruthy();
        expect(statsReads(client)).toHaveLength(1);
        expect(statsReads(client)[0][1]).toEqual({ COIN: 'TDOGE' });
    });

    it('shows a loading state and drops uncertain counts from the list subtitle', () => {
        const view = render(<DispensersBody data={null} error={null} />);
        expect(screen.getByLabelText('Loading page')).toBeTruthy();
        expect(dispensersSub({ coin: null, data: null })).toBe(
            'Newest first, every chain merged; the chain filter above narrows it',
        );

        view.rerender(
            <DispensersActions data={null} network="testnet" coin={null} />,
        );
        expect(screen.getByRole('link', { name: 'All chains' })).toBeTruthy();

        const nullCount = {
            chains: [{
                coin: 'TDOGE',
                error: null,
                summary: { ...fixture.TDOGE, dispensers: { ...fixture.TDOGE.dispensers, total: null } },
            }],
        };
        expect(dispensersSub({ coin: 'TDOGE', data: nullCount })).toBe('Newest first');
    });

    it('keeps network cards and every other chart when one section is counting', async () => {
        const data = await loadDispensersLanding({ client: clientFromFixture(), coins: COINS });
        data.merged = { ...data.merged, counting: ['dispenses'] };

        render(<DispensersBody data={data} error={null} />);

        expectNetworkCards();
        expectCounting('Dispenses per week');
        expect(screen.getByRole('img', { name: 'Dispenser status' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Expiry runway' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Notable records' })).toBeTruthy();
    });

    it('keeps network cards and every other chart when one section is null', async () => {
        const data = await loadDispensersLanding({ client: clientFromFixture(), coins: COINS });
        data.merged = { ...data.merged, runway: null };

        render(<DispensersBody data={data} error={null} />);

        expectNetworkCards();
        expect(screen.getByRole('img', { name: 'Dispenses per week' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Dispenser status' })).toBeTruthy();
        expectCounting('Expiry runway');
        expect(screen.getByRole('heading', { name: 'Leaderboard' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Notable records' })).toBeTruthy();
    });

    it('shows Still counting for a ready section backed by a family in counting', async () => {
        const data = await loadDispensersLanding({ client: clientFromFixture(), coins: COINS });
        data.merged = { ...data.merged, counting: ['dispenser'] };

        render(<DispensersBody data={data} error={null} />);

        expect(data.merged.dispensers).not.toBeNull();
        expectCounting('Status');
    });

    it('passes null counting sections through and replaces every section with its status', async () => {
        const countingBody = {
            coin: 'TBTC',
            now: 1765000000,
            dispensers: null,
            dispenses: null,
            runway: null,
            leaderboard: null,
            records: null,
            counting: ['dispenser', 'dispense_week'],
        };
        const client = { read: vi.fn().mockResolvedValue(countingBody) };
        const data = await loadDispensersLanding({ client, coins: ['TBTC'] });

        expect(data.chains[0].summary).toBe(countingBody);
        expect(data.merged).toMatchObject({
            dispensers: null,
            dispenses: null,
            runway: null,
            leaderboard: null,
            records: null,
            counting: ['dispenser', 'dispense_week'],
        });

        render(<DispensersBody data={data} error={null} />);
        // The network summary card supplies the sixth counting state.
        expect(screen.getAllByText('Still counting')).toHaveLength(6);
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.queryByText('None yet')).toBeNull();
    });
});
