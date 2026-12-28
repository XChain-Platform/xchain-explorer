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
 ********************************************************************/

import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import { setPreference } from '../../src/shell/preferences.js';

const source = 'tb1qsource000000000000000000000000000000000';
const destination = 'tb1qdestination0000000000000000000000000000000';

function initialHome() {
    return {
        network: {
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 2 },
            totals: { tokens: 1 },
        },
        blocks: {
            total: 2,
            data: [
                { actions: { sends: 50, issues: 1 }, block_index: 2, timestamp: 2 },
                { actions: {}, block_index: 1, timestamp: 1 },
            ],
        },
        history: {
            total: 1,
            data: [{
                action: 'SEND', action_index: 3,
                details: { amount: 5, destination, source, tick: 'XCHAIN' },
                timestamp: 3, tx_hash: 'abc',
            }],
        },
        actionsTotal: 1,
    };
}

function latestClient(limits = []) {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 2 },
            totals: { tokens: 1 },
        }),
        read: async (resource, _params, options = {}) => {
            if (resource === 'home' && options.query?.limit) limits.push([resource, options.query.limit]);
            if (resource === 'home') return initialHome();
            if (resource === 'blocks') {
                return {
                    data: [
                        { actions: { sends: 50, issues: 1 }, block_index: 2, timestamp: 2 },
                        { actions: {}, block_index: 1, timestamp: 1 },
                    ],
                };
            }
            if (resource === 'history') {
                return {
                    data: [{
                        action: 'SEND',
                        action_index: 3,
                        details: { amount: 5, destination, tick: 'XCHAIN' },
                        timestamp: 3,
                        tx_hash: 'abc',
                    }],
                };
            }
            if (resource === 'actions') {
                return { total: 1, data: [{ action_index: 3, source }] };
            }
            if (resource === 'token') return { market: {} };
            throw new Error(`Unexpected resource: ${resource}`);
        },
    };
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('home latest rows', () => {
    it('shows block contents and ActionDetails without the former search or columns', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={latestClient()} legacyBase="/legacy" />);

        const main = await screen.findByRole('main');
        expect(within(main).queryByRole('searchbox')).toBeNull();
        expect(within(main).queryByRole('columnheader', { name: 'Chain' })).toBeNull();
        expect(within(main).queryByRole('columnheader', { name: 'Amount' })).toBeNull();
        expect(within(main).queryByRole('columnheader', { name: 'From / to' })).toBeNull();

        const blocks = within(main).getByRole('list', { name: 'Latest Blocks' });
        const firstBlock = within(blocks).getAllByRole('listitem')[0];
        expect(within(firstBlock).getByRole('img', { name: 'TBTC' })).toBeTruthy();
        expect(within(blocks).getByText('50 sends · 1 issue')).toBeTruthy();
        expect(within(blocks).getByText('No XChain actions')).toBeTruthy();

        const actions = within(main).getByRole('list', { name: 'Latest Actions' });
        expect(within(actions).queryByRole('img')).toBeNull();
        const detail = within(actions).getByTitle(
            `${source} sent 5 XCHAIN to ${destination}`,
        );
        expect(detail.textContent).toBe(
            `${source.slice(0, 6)}…${source.slice(-6)} sent 5 XCHAIN to `
            + `${destination.slice(0, 6)}…${destination.slice(-6)}`,
        );
        expect(within(detail).getByRole('link', { name: source })).toBeTruthy();
        expect(within(detail).getByRole('link', { name: destination })).toBeTruthy();
    });

    it('does not put a rows pill in either card head', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        localStorage.setItem('xchain-explorer.pref.rows', '50');
        render(<HomePage network="testnet" client={latestClient()} legacyBase="/legacy" />);

        const blocksHead = await screen.findByRole('heading', { name: 'Latest Blocks' });
        const actionsHead = await screen.findByRole('heading', { name: 'Latest Actions' });
        expect(within(blocksHead.parentElement).queryByRole(
            'button', { name: /^Rows per page/ },
        )).toBeNull();
        expect(within(actionsHead.parentElement).queryByRole(
            'button', { name: /^Rows per page/ },
        )).toBeNull();
    });

    it('reloads both latest lists when Rows per page changes', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        const limits = [];
        render(<HomePage network="testnet" client={latestClient(limits)} legacyBase="/legacy" />);

        await waitFor(() => {
            expect(limits).toEqual([['home', 10]]);
        });
        limits.length = 0;

        act(() => {
            expect(setPreference('rows', 50)).toBe(true);
        });

        await waitFor(() => {
            expect(limits).toEqual([['home', 50]]);
        });
    });
});
