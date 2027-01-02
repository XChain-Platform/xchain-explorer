// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarketHeader } from '../../../src/templates/details/MarketHeader.jsx';

afterEach(cleanup);

const tradedMarket = Object.freeze({
    tick1: 'CARDRARE',
    tick2: 'BTC',
    tick1_price: '0.00002',
    tick2_price: '50000',
    tick1_24hr_change: '2.5',
    tick1_24hr_high: '0.00003',
    tick1_24hr_low: '0.00001',
    tick1_24hr_volume: '1250',
});

function stubClient(network = { coin: { price: { usd: 50000 } } }) {
    return {
        readNetwork: vi.fn().mockResolvedValue(network),
        read: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'marketHistory'
                ? { data: [] }
                : { asks: [], bids: [] },
        )),
    };
}

describe('MarketHeader', () => {
    it('renders a chain-quoted market and loads its USD price once', async () => {
        const client = stubClient();
        render(<MarketHeader data={tradedMarket} coin="TBTC" client={client} />);

        for (const link of screen.getAllByRole('link', { name: 'CARDRARE' })) {
            expect(link.getAttribute('href')).toBe('/TBTC/token/CARDRARE');
        }
        expect(screen.getByRole('link', { name: 'BTC' }).getAttribute('href')).toBe('/TBTC');

        const flip = screen.getByRole('link', { name: 'Flip to BTC / CARDRARE' });
        expect(flip.getAttribute('href')).toBe('/TBTC/market/BTC/CARDRARE');
        expect(flip.textContent).toBe('');
        expect(screen.getByText('0.00002')).toBeTruthy();
        expect(screen.getByText('+2.5%')).toBeTruthy();
        expect(screen.getByText('24h volume').nextSibling.textContent).toBe('1250 CARDRARE');
        expect(await screen.findByText('$1.00')).toBeTruthy();
        await waitFor(() => expect(client.readNetwork).toHaveBeenCalledTimes(1));
        expect(client.readNetwork).toHaveBeenCalledWith('TBTC');
        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'marketOrderbook',
            { COIN: 'TBTC', TICK1: 'CARDRARE', TICK2: 'BTC' },
        ));
    });

    it('shows the empty market state and dashes for all stats', () => {
        const client = stubClient();
        const { container } = render(
            <MarketHeader
                data={{ ...tradedMarket, tick1_price: '0' }}
                coin="TBTC"
                client={client}
            />,
        );

        expect(screen.getAllByText('No trades yet')).toHaveLength(2);
        for (const label of ['24h high', '24h low', '24h volume']) {
            const stat = screen.getByText(label).parentElement;
            expect(within(stat).getByText('–')).toBeTruthy();
        }
        expect(container.textContent).not.toContain('$');
    });

    it('does not load network data for a token-quoted market', async () => {
        const client = stubClient();
        render(
            <MarketHeader
                data={{ ...tradedMarket, tick2: 'XCHAIN' }}
                coin="TBTC"
                client={client}
            />,
        );

        const links = screen.getAllByRole('link', { name: 'XCHAIN' });
        expect(links.length).toBeGreaterThan(1);
        for (const link of links) expect(link.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        await waitFor(() => expect(client.readNetwork).not.toHaveBeenCalled());
        expect(screen.queryByText('$1.00')).toBeNull();
    });

    it('omits the USD value when the network read fails', async () => {
        const client = stubClient();
        client.readNetwork.mockRejectedValue(new Error('unavailable'));
        render(<MarketHeader data={tradedMarket} coin="TBTC" client={client} />);

        await waitFor(() => expect(client.readNetwork).toHaveBeenCalledTimes(1));
        expect(screen.getByText('0.00002')).toBeTruthy();
        expect(screen.queryByText('$1.00')).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
