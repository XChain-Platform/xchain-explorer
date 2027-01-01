// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import marketFixture from '../fixtures/testnet/TDOGE_api_markets_VELVETDUCK-996efe6262f3.json';
import networkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';
import tisFixture from '../fixtures/testnet/relay_url_https_3A_2F_2Fooakosimo.github.io_2Fvelvetduck-xchain-lab_2Fvelvetduck-fecdd57762e8.json';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import { DetailsTab } from '../../src/pages/token/DetailsTab.jsx';
import { TokenHeader } from '../../src/pages/token/TokenHeader.jsx';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import { loadToken } from '../../src/pages/token/loadToken.js';

const token = tokenFixture.body;
const network = networkFixture.body;
const market = marketFixture.body.data[0] ?? null;

afterEach(cleanup);

function labelOrder(view) {
    return [...view.container.querySelectorAll('dt')].map((label) => label.textContent);
}

function valueFor(view, label) {
    const term = view.getByText(label, { selector: 'dt' });
    return term.parentElement.querySelector('dd').textContent;
}

describe('loadToken route reads', () => {
    it('reads token, network, and markets only for the route coin', async () => {
        const read = vi.fn((name) => Promise.resolve(
            name === 'token' ? token : marketFixture.body,
        ));
        const readNetwork = vi.fn(() => Promise.resolve(network));

        await expect(loadToken({ read, readNetwork }, 'TLTC', 'XCHAIN')).resolves.toMatchObject({
            miss: false,
            token,
            network,
        });

        expect(read.mock.calls).toEqual([
            ['token', { COIN: 'TLTC', QUERY: 'XCHAIN' }],
            ['tokenMarkets', { COIN: 'TLTC', TICK: 'XCHAIN' }],
            ['priceSnapshots', { COIN: 'TLTC' }, { query: { limit: 100 } }],
        ]);
        expect(readNetwork.mock.calls).toEqual([['TLTC']]);
    });
});

describe('TokenHeader layout 31', () => {
    it('renders the VELVETDUCK TIS icon image in the header', async () => {
        const client = {
            read(name) {
                if (name === 'token') return Promise.resolve(token);
                if (name === 'tokenMarkets') return Promise.resolve(marketFixture.body);
                if (name === 'priceSnapshots') return Promise.resolve({ data: [] });
                throw new Error(`Unexpected read ${name}`);
            },
            readNetwork() {
                return Promise.resolve(network);
            },
            url() {
                return '/icon/TDOGE/VELVETDUCK.png';
            },
        };
        const view = render(
            <TokenPage coin="TDOGE" id="VELVETDUCK" client={client} tis={tisFixture.body} />,
        );

        await view.findByRole('heading', { level: 1, name: tisFixture.body.name });
        const image = view.container.querySelector('[data-asset-mark] img:not([data-chain-overlay])');
        expect(image?.getAttribute('src')).toBe(
            'https://ooakosimo.github.io/velvetduck-xchain-lab/velvetduck_icon.jpg',
        );
    });

    it('renders the ruled labels in order without a header Decimals row or buttons', () => {
        const view = render(
            <TokenHeader
                token={token}
                network={network}
                market={market}
                tis={{ name: 'Velvet Duck' }}
            />,
        );

        expect(labelOrder(view)).toEqual([
            'Blockchain', 'Current supply', 'Max supply', 'Owner',
            'Market cap', 'Price', 'Floor', '24h volume',
        ]);
        expect(view.getByRole('heading', { name: 'Velvet Duck' })).toBeTruthy();
        expect(view.getByText('VELVETDUCK')).toBeTruthy();
        expect(view.queryByText('Decimals')).toBeNull();
        expect(view.queryByRole('button')).toBeNull();
    });

    it('reads a market cap under one cent as under one cent', () => {
        const tiny = {
            ...token,
            market: { ...token.market, price: '0.00000001' },
            supply: { ...token.supply, current: '1' },
        };
        const view = render(
            <TokenHeader
                token={tiny}
                network={network}
                market={market}
                priceRound={{ prices: { 'DOGE/USD': '0.1' } }}
            />,
        );

        expect(valueFor(view, 'Market cap')).toBe('0.00000001 DOGE<$0.01');
    });

    it('does not append the tick to either supply and shows the open padlock', () => {
        const view = render(<TokenHeader token={token} network={network} market={market} />);

        expect(valueFor(view, 'Current supply')).toBe('555');
        expect(valueFor(view, 'Max supply')).toBe('555Unlocked');
        expect(valueFor(view, 'Current supply')).not.toContain('VELVETDUCK');
        expect(valueFor(view, 'Max supply')).not.toContain('VELVETDUCK');
        expect(view.getByText('Unlocked')).toBeTruthy();
        expect(view.getAllByText('No trades yet')).toHaveLength(4);
    });

    it('shows a closed padlock when max supply is locked', () => {
        const locked = {
            ...token,
            locks: { ...token.locks, max_supply: true },
        };
        const view = render(<TokenHeader token={locked} network={network} market={market} />);

        expect(view.getByText('Locked')).toBeTruthy();
        expect(view.queryByText('Unlocked')).toBeNull();
    });

    it('shows exact market figures and the selected token-side volume', () => {
        const traded = {
            ...token,
            market: { price: '0.5', floor: '0.25' },
        };
        const tradedNetwork = {
            ...network,
            coin: { ...network.coin, price: { ...network.coin.price, usd: '2' } },
        };
        const tradedMarket = {
            tick1: 'DOGE',
            tick2: 'VELVETDUCK',
            tick2_24hr_volume: '12',
        };
        const view = render(
            <TokenHeader token={traded} network={tradedNetwork} market={tradedMarket} />,
        );

        expect(valueFor(view, 'Market cap')).toBe('277.5 DOGE$555.00');
        expect(valueFor(view, 'Price')).toBe('0.5 DOGE$1.00');
        expect(valueFor(view, 'Floor')).toBe('0.25 DOGE$0.50');
        expect(valueFor(view, '24h volume')).toBe('12');
    });
});

describe('token tabs', () => {
    it('opens on Overview and renders the Details card on selection', async () => {
        const client = {
            read(name) {
                if (name === 'token') return Promise.resolve(token);
                if (name === 'tokenMarkets') return Promise.resolve(marketFixture.body);
                if (name === 'priceSnapshots') return Promise.resolve({ data: [] });
                throw new Error(`Unexpected read ${name}`);
            },
            readNetwork() {
                return Promise.resolve(network);
            },
            url() {
                return '/token-art.png';
            },
        };
        const view = render(
            <TokenPage coin="TDOGE" id="VELVETDUCK" client={client} tis={{ name: 'Velvet Duck' }} />,
        );

        const overview = await view.findByRole('tab', { name: 'Overview' });
        expect(overview.getAttribute('aria-selected')).toBe('true');
        expect(view.getByRole('tabpanel')).toBeTruthy();

        fireEvent.click(view.getByRole('tab', { name: 'Details' }));
        await waitFor(() => expect(view.getByRole('heading', { name: 'Details' })).toBeTruthy());
        const panel = view.getByRole('tabpanel');
        expect(within(panel).getByText('Decimals', { selector: 'dt' })).toBeTruthy();
        expect(within(panel).getByText('Max supply lock', { selector: 'dt' })).toBeTruthy();
    });

    it('keeps every Details row while formatting missing values as a dash', () => {
        const view = render(<DetailsTab token={token} />);

        expect(labelOrder(view)).toEqual([
            'Tick', 'Tick ID', 'Owner', 'Decimals', 'Description',
            'Bridge lock', 'Callback lock', 'Description lock', 'Max mint lock',
            'Max supply lock', 'Mint lock', 'Mint supply lock', 'Sleep lock',
            'Max mint', 'Max mint per address', 'Mint start block',
            'Mint stop block', 'Bridged', 'Bridge chains',
        ]);
        expect(valueFor(view, 'Bridge chains')).toBe('–');
    });
});
