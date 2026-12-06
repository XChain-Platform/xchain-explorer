// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ComposedPage, composedConfig } from '../../src/templates/composed.js';

afterEach(cleanup);

const { landing: _ignored, ...governanceConfig } = composedConfig('governance');

function sourceResponse(endpoint, coin = 'TBTC') {
    return {
        data: endpoint === 'governanceProposals'
            ? [{ proposal_id: `${coin}-proposal`, parameter: 'fee' }]
            : [{ tx_index: 1, question: `${coin} poll` }],
        total: endpoint === 'governanceProposals' ? 7 : 3,
    };
}

function fixtureClient() {
    return {
        read: vi.fn((endpoint, { COIN }) => Promise.resolve(sourceResponse(endpoint, COIN))),
    };
}

function LandingBody({ data, error, loading, coin, network, sources }) {
    const proposalTotal = sources.governance_proposals.response?.total ?? 'waiting';
    return (
        <section data-testid="landing-body">
            {error?.message ?? data?.label ?? (loading ? 'Loading landing' : 'No landing')}
            {` ${coin} ${network} proposals:${proposalTotal}`}
        </section>
    );
}

function withLanding(landing) {
    return {
        ...governanceConfig,
        landing: {
            Body: LandingBody,
            listTitle: 'Governance activity',
            listSub: 'Current records',
            ...landing,
        },
    };
}

describe('ComposedPage landing slot', () => {
    it('keeps source statistics and reads unchanged without a landing', async () => {
        const client = fixtureClient();

        render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={governanceConfig}
            />,
        );

        expect(screen.getByRole('region', { name: 'Governance statistics' })).toBeTruthy();
        expect(await screen.findAllByRole('table')).toHaveLength(2);
        expect(client.read.mock.calls).toEqual(governanceConfig.sources.map((source) => [
            source.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 25 } },
        ]));
        expect(screen.queryByRole('heading', { level: 2, name: 'Governance activity' }))
            .toBeNull();
    });

    it('loads once per key and places the landing between the title and tables heading', async () => {
        const client = fixtureClient();
        const load = vi.fn()
            .mockResolvedValueOnce({ label: 'Testnet overview' })
            .mockResolvedValueOnce({ label: 'Regtest overview' });
        const listSub = vi.fn(({ coin, network, data }) => (
            `${coin} ${network} ${data?.label ?? 'loading'}`
        ));
        const pageConfig = withLanding({ load, listSub });
        const view = render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={pageConfig}
            />,
        );

        const body = await screen.findByText(/Testnet overview TBTC testnet proposals:7/);
        expect(load).toHaveBeenCalledTimes(1);
        expect(load).toHaveBeenNthCalledWith(1, { client, coin: 'TBTC', network: 'testnet' });
        expect(screen.queryByRole('region', { name: 'Governance statistics' })).toBeNull();
        const title = screen.getByRole('heading', { level: 1, name: 'Governance' });
        const listTitle = screen.getByRole('heading', {
            level: 2,
            name: 'Governance activity',
        });
        expect(title.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
        expect(body.compareDocumentPosition(listTitle) & Node.DOCUMENT_POSITION_FOLLOWING)
            .not.toBe(0);
        expect(listSub).toHaveBeenCalledWith({
            coin: 'TBTC',
            network: 'testnet',
            data: { label: 'Testnet overview' },
        });
        expect(screen.getByText('TBTC testnet Testnet overview')).toBeTruthy();
        expect(screen.getByRole('region', { name: 'Governance activity' })
            .getAttribute('aria-labelledby')).toBe('composed-section-title');

        view.rerender(
            <ComposedPage
                client={client}
                coin="RBTC"
                network="regtest"
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByText(/Regtest overview RBTC regtest proposals:7/)).toBeTruthy();
        expect(load).toHaveBeenCalledTimes(2);
        expect(load).toHaveBeenNthCalledWith(2, { client, coin: 'RBTC', network: 'regtest' });
    });

    it('does not reload the same key when the load function changes', async () => {
        const client = fixtureClient();
        const firstLoad = vi.fn().mockResolvedValue({ label: 'Testnet overview' });
        const nextLoad = vi.fn().mockResolvedValue({ label: 'Next overview' });
        const view = render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={withLanding({ load: firstLoad })}
            />,
        );

        expect(await screen.findByText(/Testnet overview TBTC testnet/)).toBeTruthy();
        expect(firstLoad).toHaveBeenCalledTimes(1);
        view.rerender(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={withLanding({ load: nextLoad })}
            />,
        );

        expect(firstLoad).toHaveBeenCalledTimes(1);
        expect(nextLoad).not.toHaveBeenCalled();
        view.rerender(
            <ComposedPage
                client={client}
                coin="RBTC"
                network="testnet"
                pageConfig={withLanding({ load: nextLoad })}
            />,
        );

        expect(await screen.findByText(/Next overview RBTC testnet/)).toBeTruthy();
        expect(firstLoad).toHaveBeenCalledTimes(1);
        expect(nextLoad).toHaveBeenCalledTimes(1);
        expect(nextLoad).toHaveBeenCalledWith({ client, coin: 'RBTC', network: 'testnet' });
    });

    it('passes a load rejection to the body without hiding either table', async () => {
        const client = fixtureClient();
        const failure = new Error('Landing unavailable');
        const pageConfig = withLanding({
            load: vi.fn().mockRejectedValue(failure),
        });

        render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByText(/Landing unavailable/)).toBeTruthy();
        expect(await screen.findAllByRole('table')).toHaveLength(2);
        expect(screen.getByRole('heading', { level: 2, name: 'Governance activity' }))
            .toBeTruthy();
    });

    it('ignores a stale landing result after the key changes', async () => {
        const client = fixtureClient();
        let settleFirst;
        const first = new Promise((resolve) => { settleFirst = resolve; });
        const load = vi.fn()
            .mockReturnValueOnce(first)
            .mockResolvedValueOnce({ label: 'Current overview' });
        const pageConfig = withLanding({ load });
        const view = render(
            <ComposedPage
                client={client}
                coin="TBTC"
                network="testnet"
                pageConfig={pageConfig}
            />,
        );

        await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
        expect(screen.getByText(/Loading landing TBTC testnet/)).toBeTruthy();
        view.rerender(
            <ComposedPage
                client={client}
                coin="RBTC"
                network="regtest"
                pageConfig={pageConfig}
            />,
        );
        expect(await screen.findByText(/Current overview RBTC regtest/)).toBeTruthy();
        await act(async () => {
            settleFirst({ label: 'Stale overview' });
            await first;
        });

        expect(screen.queryByText(/Stale overview/)).toBeNull();
        expect(screen.getByText(/Current overview RBTC regtest/)).toBeTruthy();
    });
});
