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

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AddressHeader } from '../../src/pages/address/AddressHeader.jsx';
import { AddressPage, BalancesPanel } from '../../src/pages/address/AddressPage.jsx';

const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/testnet');
const ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

function body(file) {
    return JSON.parse(readFileSync(join(FIXTURES, file), 'utf8')).body;
}

const info = body('TBTC_api_address_tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl-37acc1610a83.json');
const balances = body('TBTC_api_balances_tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl_limit_25-8f8305a579f7.json');
const history = body('TBTC_api_history_tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl_address_limit_1-efe9507c7ab6.json');
const testnet = body('TBTC_api_network-8f71a6037d55.json');
const mainnet = body('BTC_api_network-03cd34cea6e8.json');

function pageClient({ miss = false } = {}) {
    return {
        read: vi.fn((endpoint) => {
            if (endpoint === 'address') {
                if (miss) return Promise.reject(Object.assign(new Error('miss'), { status: 400 }));
                return Promise.resolve(info);
            }
            if (endpoint === 'addressBalances') return Promise.resolve(balances);
            return Promise.resolve({ total: 0, data: [] });
        }),
        readNetwork: vi.fn(() => Promise.resolve(testnet)),
        readCount: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'addressHistory' ? history : { total: 0, data: [] },
        )),
    };
}

afterEach(cleanup);

describe('AddressHeader', () => {
    it('renders the identity, QR, ordered sheet, and dollar value beside every amount', () => {
        const view = render(
            <AddressHeader
                coin="BTC"
                address={ADDRESS}
                info={info}
                network={mainnet}
                historyFirst={history.data[0]}
            />,
        );

        expect(view.getByRole('heading', { name: ADDRESS })).toBeTruthy();
        expect(view.getByText('Address')).toBeTruthy();
        expect(view.getByRole('img', { name: 'Address QR code' })).toBeTruthy();
        expect(view.getByText('Bitcoin Mainnet')).toBeTruthy();
        expect(view.getAllByText('$211.04')).toHaveLength(3);
        expect(view.getByText('$0.00')).toBeTruthy();
        expect(view.getByText('P2WPKH')).toBeTruthy();
        expect(view.getByRole('link', { name: 'Block 163,736' })).toBeTruthy();

        expect(view.getAllByRole('term').map((node) => node.textContent)).toEqual([
            'Blockchain',
            'Confirmed balance',
            'Pending',
            'Estimated value',
            'Total received',
            'Confirmed UTXOs',
            'Address type',
            'Last activity',
        ]);
    });
});

describe('BalancesPanel', () => {
    it('renders token marks, links, decimal amounts, and bounded supply shares', () => {
        const view = render(<BalancesPanel balances={balances} coin="TBTC" />);
        const headers = view.getAllByRole('columnheader').map((node) => node.textContent);

        expect(view.getByText('Token balances')).toBeTruthy();
        expect(view.getByText('6 tokens')).toBeTruthy();
        expect(headers).toEqual(['Token', 'Amount', 'Share of supply']);
        expect(view.getAllByText('CARDCOMMON')[0].closest('a').getAttribute('href'))
            .toBe('/TBTC/token/CARDCOMMON');
        expect(view.container.querySelectorAll('[data-asset-mark]')).toHaveLength(6);
        expect(view.getByText('12,985.0467107')).toBeTruthy();
        expect(view.getByText('0.70%')).toBeTruthy();
        expect(view.getAllByText('100.00%')).toHaveLength(1);
    });
});

describe('AddressPage', () => {
    it('opens Balances first, reads seven visible counts, and reads More once', async () => {
        const client = pageClient();
        render(<AddressPage coin="TBTC" id={ADDRESS} client={client} />);

        await screen.findByRole('heading', { name: ADDRESS });
        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(7));
        expect(client.read.mock.calls).toEqual([
            ['address', { COIN: 'TBTC', QUERY: ADDRESS }],
            [
                'addressBalances',
                { COIN: 'TBTC', QUERY: ADDRESS },
                { query: { limit: 25 } },
            ],
        ]);
        expect(client.readNetwork.mock.calls).toEqual([['TBTC']]);
        expect(client.readCount).toHaveBeenNthCalledWith(
            1,
            'addressHistory',
            { COIN: 'TBTC', QUERY: ADDRESS },
        );
        expect(screen.getByRole('tab', { name: 'Balances' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByText('Token balances')).toBeTruthy();
        expect(client.readCount.mock.calls.map(([endpoint]) => endpoint)).toEqual([
            'addressHistory',
            'addressDebits',
            'addressCredits',
            'addressFees',
            'addressExecutions',
            'addressSends',
            'addressEscrows',
        ]);

        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        await waitFor(() => expect(client.readCount).toHaveBeenCalledTimes(32));
        expect(within(screen.getByRole('dialog', { name: 'All sections' }))
            .getByRole('button', { name: /Addresses/ })).toBeTruthy();

        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        fireEvent.click(screen.getByRole('button', { name: 'More' }));
        expect(client.readCount).toHaveBeenCalledTimes(32);
    });

    it('renders not-found for the live TDOGE address miss shape', async () => {
        const client = pageClient({ miss: true });
        render(<AddressPage coin="TDOGE" id={ADDRESS} client={client} />);

        expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeTruthy();
        expect(screen.queryByRole('heading', { name: ADDRESS })).toBeNull();
        expect(client.read).toHaveBeenCalledWith(
            'address',
            { COIN: 'TDOGE', QUERY: ADDRESS },
        );
        expect(client.readNetwork).toHaveBeenCalledWith('TDOGE');
        expect(client.read).toHaveBeenCalledWith(
            'addressBalances',
            { COIN: 'TDOGE', QUERY: ADDRESS },
            { query: { limit: 25 } },
        );
        expect(client.readCount).toHaveBeenCalledWith(
            'addressHistory',
            { COIN: 'TDOGE', QUERY: ADDRESS },
        );
    });
});
