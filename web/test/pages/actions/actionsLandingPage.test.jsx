// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    actionsLanding,
    ActionsLandingBody,
} from '../../../src/pages/actions/ActionsLanding.jsx';
import { mergeActionsLanding } from '../../../src/pages/actions/actionsLandingData.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/utilityAndBetting.js';
import { activityStats } from '../../fixtures/activityStats.js';

const actionsConfig = configs.find(({ path }) => path === 'actions');

function fixtureClient({ rejectStats = null } = {}) {
    return {
        readNetwork: vi.fn((coin) => Promise.resolve(activityStats[coin].network)),
        read: vi.fn((endpoint, { COIN }) => {
            if (endpoint === 'activityStats' && COIN === rejectStats) {
                return Promise.reject(new Error('activity stats unavailable'));
            }
            if (endpoint === 'activityStats') return Promise.resolve(activityStats[COIN].stats);
            if (endpoint === 'actions') return Promise.resolve(activityStats[COIN].actions);
            if (endpoint === 'history') return Promise.resolve(activityStats[COIN].actions);
            return Promise.reject(new Error(`Unexpected endpoint: ${endpoint}`));
        }),
    };
}

function expectLandingBeforeList() {
    const listTitle = screen.getByRole('heading', { level: 2, name: 'All actions' });
    const table = screen.getByRole('table');
    for (const label of [
        'Total actions',
        'Last 24 hours',
        'Latest action',
        'Mempool',
        'Action mix',
        'Actions per day',
        'Records by type',
    ]) {
        const element = screen.getByText(label);
        expect(element.compareDocumentPosition(listTitle) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
    }
    expect(listTitle.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)
        .not.toBe(0);
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('actions landing page', () => {
    it('wires the selected landing into the actions config without a header control', () => {
        expect(actionsConfig.landing).toBe(actionsLanding);
        expect(actionsLanding.Actions).toBeUndefined();
        expect(actionsLanding.listTitle).toBe('All actions');
    });

    it('renders the network breakdown before the table with nine landing reads', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                network="testnet"
                path="actions"
                pageConfig={actionsConfig}
                client={client}
            />,
        );

        expect(await screen.findByText('7,699 actions, newest first, every chain')).toBeTruthy();
        expectLandingBeforeList();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
        expect(client.readNetwork).toHaveBeenCalledTimes(3);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'actions')).toHaveLength(3);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'activityStats'))
            .toHaveLength(3);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'history')).toHaveLength(3);
    });

    it('renders the TBTC breakdown before the table with three landing reads', async () => {
        const client = fixtureClient();

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="actions"
                pageConfig={actionsConfig}
                client={client}
            />,
        );

        expect(await screen.findByText('593 actions, newest first')).toBeTruthy();
        expectLandingBeforeList();
        expect(client.readNetwork).toHaveBeenCalledTimes(1);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'actions')).toHaveLength(1);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'activityStats'))
            .toHaveLength(1);
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'history')).toHaveLength(1);
    });

    it('keeps figures from answered reads and the table after one stats rejection', async () => {
        const client = fixtureClient({ rejectStats: 'TLTC' });

        render(
            <ListPage
                network="testnet"
                path="actions"
                pageConfig={actionsConfig}
                client={client}
            />,
        );

        expect(await screen.findByText(
            'These figures leave out Litecoin, which did not answer.',
        )).toBeTruthy();
        expect(screen.getByText('7,699')).toBeTruthy();
        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(screen.getByRole('table')).toBeTruthy();
        expect(screen.queryByText(/needs new endpoint/i)).toBeNull();
    });

    it('uses the count-free subtitle while loading and for incomplete totals', async () => {
        const client = fixtureClient();
        const loadingConfig = {
            ...actionsConfig,
            landing: { ...actionsLanding, load: () => new Promise(() => {}) },
        };

        render(
            <ListPage
                network="testnet"
                path="actions"
                pageConfig={loadingConfig}
                client={client}
            />,
        );

        expect(screen.getByText('Newest first, every chain')).toBeTruthy();
        expect(screen.getAllByText('Loading')).toHaveLength(4);
        expect(screen.getByLabelText('Action statistics').getAttribute('aria-busy')).toBe('true');
        await screen.findByRole('table');

        expect(actionsLanding.listSub({
            coins: ['TBTC'],
            data: { unavailable: [], total: null },
        })).toBe('Newest first');
        expect(actionsLanding.listSub({
            coins: ['TBTC', 'TDOGE', 'TLTC'],
            data: { unavailable: ['TLTC'], total: { value: 7699 } },
        })).toBe('Newest first, every chain');
    });

    it('renders every null or counting section as still counting', () => {
        render(
            <ActionsLandingBody
                error={null}
                data={{
                    unavailable: [],
                    counting: ['total', 'recent', 'latest', 'mempool', 'by_type', 'days', 'records'],
                    series: [],
                    total: null,
                    recent: null,
                    latest: null,
                    mempool: null,
                    mix: null,
                    days: null,
                    records: null,
                    caption: null,
                }}
            />,
        );

        expect(screen.getAllByText('Still counting')).toHaveLength(7);
        expect(screen.queryByText('0')).toBeNull();
        expect(screen.queryByText('–')).toBeNull();
        expect(screen.queryByText(/unavailable right now/i)).toBeNull();
    });

    it.each([
        ['MESSAGE', 'lucide-message-square'],
        ['SEND', 'lucide-send'],
    ])('shows the own %s icon in the partial-data latest tile', (action, iconClass) => {
        render(
            <ActionsLandingBody
                error={null}
                data={{
                    unavailable: [],
                    counting: ['total', 'recent', 'mempool', 'by_type', 'days', 'records'],
                    series: [],
                    total: null,
                    recent: null,
                    latest: { action, block: 42, label: 'Bitcoin' },
                    mempool: null,
                    mix: null,
                    days: null,
                    records: null,
                    caption: null,
                }}
            />,
        );

        const tile = screen.getByText('Latest action').closest('section');
        expect(tile.querySelector(`.${iconClass}`)).toBeTruthy();
        expect(tile.querySelector('.lucide-circle-dot')).toBeNull();
    });

    it('keeps null stat sections and the counting list through the loader merge', () => {
        const result = mergeActionsLanding(['TBTC'], [{
            coin: 'TBTC',
            network: activityStats.TBTC.network,
            actions: activityStats.TBTC.actions,
            stats: {
                ...activityStats.TBTC.stats,
                counting: ['recent', 'by_type', 'days'],
                recent: null,
                by_type: null,
                days: null,
            },
        }]);

        expect(result.counting).toEqual(['recent', 'by_type', 'days']);
        expect(result.recent).toBeNull();
        expect(result.mix).toBeNull();
        expect(result.days).toBeNull();
        expect(result.total.value).toBe(activityStats.TBTC.actions.total);
    });

    it('shows only the muted availability line for a landing error', () => {
        const { container } = render(
            <ActionsLandingBody data={null} error={new Error('failed')} />,
        );

        expect(screen.getByText('Activity figures are unavailable right now.')).toBeTruthy();
        expect(container.querySelectorAll('section')).toHaveLength(0);
    });
});
