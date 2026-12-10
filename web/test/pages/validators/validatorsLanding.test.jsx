// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ValidatorsLanding } from '../../../src/pages/validators/ValidatorsLanding.jsx';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { listConfig } from '../../../src/templates/listRegistry.js';
import { stakingSummary } from '../../fixtures/stakingSummary.js';

const TABLE_ROW = {
    block_index: '156284',
    timestamp: '1791763200',
    source: 'tb1qvalidator',
    signing_pubkey: '02abc',
    version: '1',
    amount: '100',
    hub_addr: null,
    hub_chains: null,
    hub_status: 'unregistered',
};

beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/TBTC/validators');
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('ValidatorsLanding', () => {
    it('renders the four validator cards in the layout order', () => {
        render(<ValidatorsLanding data={stakingSummary} error={null} />);

        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual([
                'Validator set health',
                'Hub registration',
                'Capability coverage',
                'Attestation share',
            ]);
    });

    it('renders the loading and endpoint-pending states', () => {
        const view = render(<ValidatorsLanding data={null} error={null} />);

        expect(screen.getByText('Loading validator set health...')).toBeTruthy();
        view.rerender(<ValidatorsLanding data={null} error={new Error('offline')} />);
        expect(screen.getByText('Still counting')).toBeTruthy();
        expect(screen.queryByText(/not available/i)).toBeNull();
    });

    it('renders one shared card for a chain without stakes', () => {
        render(
            <ValidatorsLanding
                data={{ ...stakingSummary, stake_rows: { rows: 0 } }}
                error={null}
            />,
        );

        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual(['Validator set health']);
        expect(screen.getByText('No stakes recorded on this chain yet.')).toBeTruthy();
    });

    it('renders every card and its own empty state while a section is counting', () => {
        render(
            <ValidatorsLanding
                data={{
                    ...stakingSummary,
                    counting: ['valid', 'capabilities'],
                    valid: null,
                    capabilities: null,
                }}
                error={null}
            />,
        );

        expect(screen.getByText('Some figures are still being counted.')).toBeTruthy();
        expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent))
            .toEqual([
                'Validator set health',
                'Hub registration',
                'Capability coverage',
                'Attestation share',
            ]);
        expect(screen.getByText("The hub's capability rows cannot be reached right now."))
            .toBeTruthy();
        const healthCard = screen.getByRole('heading', { level: 3, name: 'Validator set health' })
            .closest('section');
        expect(within(healthCard).getByText('Still counting')).toBeTruthy();
        expect(within(healthCard).queryByText(/not available/i)).toBeNull();
        expect(screen.queryByText('0 of 0')).toBeNull();
    });
});

describe('validators ListPage landing', () => {
    function pageClient(summary = stakingSummary) {
        return {
            read: vi.fn((endpoint, _params, options) => {
                if (endpoint === 'stakingStats') return Promise.resolve(summary);
                return Promise.resolve({
                    data: [TABLE_ROW],
                    total: 18,
                    page: options?.query?.page ?? 1,
                });
            }),
        };
    }

    function renderPage(client) {
        return render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="validators"
                client={client}
                pageConfig={listConfig('validators')}
            />,
        );
    }

    it('loads the summary once and keeps it while paging the table', async () => {
        const client = pageClient();
        renderPage(client);

        expect(screen.getByRole('heading', { level: 2, name: 'All validators' })).toBeTruthy();
        expect(screen.getByText('Valid stake rows, newest first')).toBeTruthy();
        expect(await screen.findByText('18 valid stake rows, newest first')).toBeTruthy();
        await screen.findByRole('table');
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'stakingStats'))
            .toHaveLength(1);

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'validators',
            { COIN: 'TBTC' },
            { query: { limit: 10, page: 2 } },
        ));
        expect(client.read.mock.calls.filter(([endpoint]) => endpoint === 'stakingStats'))
            .toHaveLength(1);
    });

    it('omits the list count while loading or when the count is null', async () => {
        let resolveSummary;
        const loadingClient = pageClient();
        loadingClient.read.mockImplementation((endpoint) => {
            if (endpoint === 'stakingStats') {
                return new Promise((resolve) => { resolveSummary = resolve; });
            }
            return Promise.resolve({ data: [TABLE_ROW], total: 1 });
        });
        const view = renderPage(loadingClient);

        expect(screen.getByText('Valid stake rows, newest first')).toBeTruthy();
        resolveSummary({ ...stakingSummary, valid: { ...stakingSummary.valid, rows: null } });
        await screen.findByRole('heading', { level: 3, name: 'Validator set health' });
        expect(screen.getByText('Valid stake rows, newest first')).toBeTruthy();

        view.unmount();
        const failedClient = pageClient();
        failedClient.read.mockImplementation((endpoint) => (
            endpoint === 'stakingStats'
                ? Promise.reject(new Error('missing endpoint'))
                : Promise.resolve({ data: [TABLE_ROW], total: 1 })
        ));
        renderPage(failedClient);

        expect(await screen.findByText('Still counting')).toBeTruthy();
        expect(screen.queryByText(/not available/i)).toBeNull();
        expect(screen.getByText('Valid stake rows, newest first')).toBeTruthy();
    });

    it('includes a numeric valid row count after the summary loads', async () => {
        renderPage(pageClient({
            ...stakingSummary,
            valid: { ...stakingSummary.valid, rows: 18 },
        }));

        expect(await screen.findByText('18 valid stake rows, newest first')).toBeTruthy();
    });
});
