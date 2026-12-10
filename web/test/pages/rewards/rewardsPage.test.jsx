// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { loadRewardStatsMock } = vi.hoisted(() => ({
    loadRewardStatsMock: vi.fn(),
}));

vi.mock('../../../src/pages/rewards/loadRewardStats.js', () => ({
    loadRewardStats: loadRewardStatsMock,
}));

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';
import { listConfig } from '../../../src/templates/listRegistry.js';
import fixture from './rewardStats.fixture.json';

const REWARD_ROWS = [
    {
        block_index: 156284,
        timestamp: 1791763200,
        source: 'tb1qrewardone',
        signing_pubkey: '02abc',
        reward_type: 'anchor_bundle',
        amount: 10,
    },
    {
        block_index: 156283,
        timestamp: 1791763100,
        source: 'tb1qrewardtwo',
        signing_pubkey: '03def',
        reward_type: 'rollcall_publish',
        amount: 5,
    },
];

const COUNTING_STATS = {
    rewards: null,
    rewards_24h: null,
    rewards_7d: null,
    daily: null,
    by_type: null,
    counting: ['rewards', 'rewards_24h', 'rewards_7d', 'daily', 'by_type'],
};

const PARTIAL_COUNTING_STATS = {
    ...fixture,
    rewards_24h: null,
    counting: ['rewards_24h'],
};

function pageClient({ stats = fixture, rejectStats = false } = {}) {
    return {
        read: vi.fn((endpoint) => {
            if (endpoint === 'rewardStats') {
                return rejectStats
                    ? Promise.reject(new Error('reward stats unavailable'))
                    : Promise.resolve(stats);
            }
            if (endpoint === 'rewards') {
                return Promise.resolve({ data: REWARD_ROWS, total: 190 });
            }
            return Promise.reject(new Error(`Unexpected endpoint: ${endpoint}`));
        }),
    };
}

function renderPage(coin, client) {
    return render(
        <ListPage
            coin={coin}
            network="testnet"
            path="rewards"
            client={client}
            pageConfig={listConfig('rewards')}
        />,
    );
}

function follows(first, second) {
    return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

beforeEach(() => {
    loadRewardStatsMock.mockReset();
    loadRewardStatsMock.mockImplementation(({ client, coin }) => (
        ['BTC', 'TBTC', 'RBTC'].includes(coin)
            ? client.read('rewardStats', { COIN: coin })
            : Promise.resolve(null)
    ));
    window.localStorage.clear();
    window.history.replaceState({}, '', '/TBTC/rewards');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('rewards list page', () => {
    it('keeps the primary accent identical in the standard light and dark themes', () => {
        const accentPrimary = TOKEN_VALUES.find(({ name }) => name === '--xc-accent-primary');

        expect(accentPrimary).toEqual({
            name: '--xc-accent-primary',
            light: '#1A7BAC',
            dark: '#1A7BAC',
            paint: false,
        });
    });

    it('renders the TBTC statistics in order before the rewards table', async () => {
        const client = pageClient();
        renderPage('TBTC', client);

        const subtitle = await screen.findByText('190 rewards, newest first');
        const table = await screen.findByRole('table');
        const sections = [
            screen.getByRole('heading', { level: 3, name: 'Rewards per day' }),
            screen.getByRole('heading', { level: 3, name: 'Days with a reward' }),
            screen.getByRole('heading', { level: 3, name: 'By reward type' }),
            screen.getByRole('heading', { level: 2, name: 'All rewards' }),
            table,
        ];

        for (let index = 0; index < sections.length - 1; index += 1) {
            expect(follows(sections[index], sections[index + 1])).toBe(true);
        }
        expect(follows(sections[3], subtitle)).toBe(true);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'rewardStats'))
            .toHaveLength(1);
        expect(screen.getAllByRole('row')).toHaveLength(3);
    });

    it('skips reward statistics for TLTC and still renders the list', async () => {
        const client = pageClient();
        renderPage('TLTC', client);

        expect(screen.getByText('Newest first')).toBeTruthy();
        expect(await screen.findByRole('table')).toBeTruthy();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'rewardStats'))
            .toHaveLength(0);
    });

    it('keeps the rewards list when reward statistics reject', async () => {
        const client = pageClient({ rejectStats: true });
        renderPage('TBTC', client);

        expect(await screen.findAllByText('Still counting')).toHaveLength(3);
        expect(screen.getByText('Newest first')).toBeTruthy();
        expect(await screen.findByRole('table')).toBeTruthy();
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'rewardStats'))
            .toHaveLength(1);
    });

    it('shows every null section listed as counting and keeps the rewards list', async () => {
        const client = pageClient({ stats: COUNTING_STATS });
        renderPage('TBTC', client);

        const table = await screen.findByRole('table');
        const headings = [
            screen.getByRole('heading', { level: 3, name: 'Rewards per day' }),
            screen.getByRole('heading', { level: 3, name: 'Days with a reward' }),
            screen.getByRole('heading', { level: 3, name: 'By reward type' }),
        ];

        expect(screen.getAllByText('Still counting')).toHaveLength(3);
        expect(screen.queryByText('–')).toBeNull();
        for (const heading of headings) {
            expect(heading.closest('section').textContent).toContain('Still counting');
            expect(follows(heading, table)).toBe(true);
        }
    });

    it('keeps available section figures when one reward section is counting', async () => {
        const client = pageClient({ stats: PARTIAL_COUNTING_STATS });
        renderPage('TBTC', client);

        await screen.findByRole('table');
        const daily = screen.getByRole('heading', {
            level: 3,
            name: 'Rewards per day',
        }).closest('section');
        const days = screen.getByRole('heading', {
            level: 3,
            name: 'Days with a reward',
        }).closest('section');
        const types = screen.getByRole('heading', {
            level: 3,
            name: 'By reward type',
        }).closest('section');

        expect(within(daily).getByText('Still counting')).toBeTruthy();
        expect(within(daily).queryByText('0')).toBeNull();
        expect(within(daily).queryByText('–')).toBeNull();
        expect(within(days).getByText(/of 100/)).toBeTruthy();
        expect(within(days).queryByText('Still counting')).toBeNull();
        expect(within(types).getByText('162')).toBeTruthy();
        expect(within(types).queryByText('Still counting')).toBeNull();
    });
});
