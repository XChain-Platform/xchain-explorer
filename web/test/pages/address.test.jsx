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
import { setPreference } from '../../src/shell/preferences.js';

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

// Real mainnet answers from the balances API: amounts arrive in whole tokens
function liveBalances(name) {
    return JSON.parse(readFileSync(join(FIXTURES, `../live/DOGE_api_balances_${name}.json`), 'utf8')).body;
}

function pageClient({ miss = false, balanceResponse = balances } = {}) {
    return {
        read: vi.fn((endpoint) => {
            if (endpoint === 'address') {
                if (miss) return Promise.reject(Object.assign(new Error('miss'), { status: 400 }));
                return Promise.resolve(info);
            }
            if (endpoint === 'addressBalances') return Promise.resolve(balanceResponse);
            return Promise.resolve({ total: 0, data: [] });
        }),
        readNetwork: vi.fn(() => Promise.resolve(testnet)),
        readCount: vi.fn((endpoint) => Promise.resolve(
            endpoint === 'addressHistory' ? history : { total: 0, data: [] },
        )),
    };
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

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
    it('renders the portfolio columns, token links, and rows sorted by value', () => {
        const priced = {
            ...balances,
            data: balances.data.map((balance, index) => ({
                ...balance,
                coin_price: String(index + 1),
            })),
        };
        const view = render(
            <BalancesPanel balances={priced} coin="TBTC" network={testnet} />,
        );
        const headers = view.getAllByRole('columnheader').map((node) => node.textContent);
        const tokenLinks = view.getAllByRole('row').slice(1).map(
            (row) => within(row).getAllByRole('link')[0],
        );

        expect(view.queryByText('Token balances')).toBeNull();
        expect(view.getAllByText('6 tokens')).toHaveLength(2);
        expect(view.getAllByText('Page 1 of 1')).toHaveLength(2);
        expect(headers).toEqual([
            'Token',
            'Amount',
            'Price (BTC)',
            'Value (BTC)',
            'Value (USD)',
            '% of portfolio',
            'View',
        ]);
        expect(tokenLinks.map((link) => link.textContent)).toEqual([
            'XCHAIN',
            'JAVIERTEST',
            'PARQA28',
            'DOGE.BRIDGEQA',
            'CARDCOMMON',
            'CARDRARE',
        ]);
        expect(tokenLinks.find((link) => link.textContent === 'CARDCOMMON').getAttribute('href'))
            .toBe('/TBTC/token/CARDCOMMON');
        expect(view.container.querySelectorAll('img')).toHaveLength(6);
        expect(tokenLinks.every((link) => link.querySelector('img'))).toBe(true);
        expect(view.getByText('12,985.0467107')).toBeTruthy();
        expect(view.getByText('65.26%')).toBeTruthy();
    });

    it.each([10, 20])('shows %i of 30 loaded balances a page without another read', async (size) => {
        setPreference('rows', size);
        const token = (number) => `TOKEN${String(number).padStart(2, '0')}`;
        const balanceResponse = {
            total: 30,
            data: Array.from({ length: 30 }, (_, index) => ({
                amount: String(30 - index),
                coin_price: '1',
                decimals: 0,
                tick: `TOKEN${String(index + 1).padStart(2, '0')}`,
            })),
        };
        const client = pageClient({ balanceResponse });
        render(<AddressPage coin="TBTC" id={ADDRESS} client={client} />);

        await screen.findByRole('heading', { name: ADDRESS });
        const pages = Math.ceil(30 / size);
        expect(screen.getAllByText(`Page 1 of ${pages}`)).toHaveLength(2);
        expect(screen.getByText(token(1))).toBeTruthy();
        expect(screen.queryByText(token(size + 1))).toBeNull();
        const reads = client.read.mock.calls.length;

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);

        expect(screen.getAllByText(`Page 2 of ${pages}`)).toHaveLength(2);
        expect(screen.queryByText(token(size))).toBeNull();
        expect(screen.getByText(token(size + 1))).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(reads);
    });

    it('shows a dash for every portfolio share when all prices are zero', () => {
        const view = render(
            <BalancesPanel balances={balances} coin="TBTC" network={testnet} />,
        );
        const shareCells = view.getAllByRole('row').slice(1).map(
            (row) => within(row).getAllByRole('cell')[5].textContent,
        );

        expect(shareCells).toEqual(Array(6).fill('–'));
    });

    it('keeps tiny calculated values in full decimal notation', () => {
        const view = render(
            <BalancesPanel
                balances={{
                    data: [{ tick: 'TINY', amount: '0.00000001', coin_price: '1', decimals: 8 }],
                    total: 1,
                }}
                coin="TBTC"
                network={testnet}
            />,
        );
        const cells = within(view.getAllByRole('row')[1]).getAllByRole('cell');

        expect(cells[3].textContent).toBe('0.00000001');
        expect(cells[5].textContent).toBe('100.00%');
    });

    it('reports loaded and total tokens when the API total exceeds the loaded rows', () => {
        const view = render(
            <BalancesPanel
                balances={{ ...balances, total: 700 }}
                coin="TBTC"
                network={testnet}
            />,
        );

        expect(view.getAllByText('6 of 700 tokens')).toHaveLength(2);
    });

    it('shows the full pending amount in one inline amount-cell element', () => {
        const view = render(
            <BalancesPanel
                balances={{
                    data: [{ tick: 'XCHAIN', amount: '620467.0076529', coin_price: '0', decimals: 8 }],
                    total: 1,
                }}
                coin="TBTC"
                network={testnet}
                pending={{ totals: [{ tick: 'XCHAIN', credit: '620467.0076529', debit: '0' }] }}
            />,
        );
        const amountCell = within(view.getAllByRole('row')[1]).getAllByRole('cell')[1];

        expect(amountCell.textContent).toBe('620,467.0076529 (+620,467.0076529 pending)');
        expect(amountCell.children).toHaveLength(1);
        expect(amountCell.firstElementChild.tagName).toBe('SPAN');
    });

    it.each([undefined, null, '', 0, '0', '0.00000000'])(
        'shows dashes for an unpriced token with coin_price %j while keeping sorting and shares',
        (price) => {
            const live = liveBalances('whole');
            const view = render(
                <BalancesPanel
                    balances={{
                        ...live,
                        data: [
                            { ...live.data[0], tick: 'UNPRICED', coin_price: price },
                            { tick: 'TINY', amount: '1', coin_price: '0.00000001', decimals: 8 },
                        ],
                        total: 2,
                    }}
                    coin="DOGE"
                    network={mainnet}
                    priceRound={{ prices: { 'DOGE/USD': '100' } }}
                    pending={{ totals: [{ tick: 'UNPRICED', credit: '2', debit: '0' }] }}
                />,
            );
            const rows = view.getAllByRole('row').slice(1);
            const tiny = within(rows[0]).getAllByRole('cell').map((cell) => cell.textContent);
            const unpriced = within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent);

            expect(tiny.slice(0, 6)).toEqual([
                'TINY', '1', '0.00000001', '0.00000001', '<$0.01', '100.00%',
            ]);
            expect(unpriced.slice(0, 6)).toEqual([
                'UNPRICED', '620,467.0076529 (+2 pending)', '–', '–', '–', '0.00%',
            ]);
        },
    );

    it('shows dashes for a pending-only token without changing its amount or portfolio share', () => {
        const view = render(
            <BalancesPanel
                balances={liveBalances('dust')}
                coin="DOGE"
                network={mainnet}
                pending={{ totals: [{ tick: 'WAITING', credit: '2', debit: '0' }] }}
            />,
        );
        const cells = within(view.getAllByRole('row')[1]).getAllByRole('cell');

        expect(cells.slice(0, 6).map((cell) => cell.textContent)).toEqual([
            'WAITING', '0 (+2 pending)', '–', '–', '–', '–',
        ]);
    });
});

describe('XCHAIN holding value', () => {
    it.each([
        ['whole', '620,467.0076529', '$276,701.05'],
        ['dust', '0.0000287', '<$0.01'],
    ])('values the live %s balance without dividing it', (name, amount, value) => {
        const view = render(
            <BalancesPanel
                balances={liveBalances(name)}
                coin="DOGE"
                network={mainnet}
                priceRound={{ prices: { 'XCHAIN/USD': '0.4459561' } }}
            />,
        );
        const cells = within(view.getAllByRole('row')[1]).getAllByRole('cell');

        expect(cells[1].textContent).toBe(amount);
        expect(cells[2].textContent).toBe('–');
        expect(cells[3].textContent).toBe('–');
        expect(cells[4].textContent).toBe(value);
        expect(cells[5].textContent).toBe('–');
    });

    it('reads a header coin balance under one cent as under one cent', () => {
        const dust = { ...info, balances: { ...info.balances, confirmed: '0.00000001' } };
        const view = render(<AddressHeader coin="BTC" address={ADDRESS} info={dust} network={mainnet} />);

        expect(view.getByText('<$0.01')).toBeTruthy();
    });
});

describe('signed and non-XCHAIN holding values', () => {
    it('puts the sign of a negative Pending amount in front of the dollars', () => {
        const waiting = { ...info, balances: { ...info.balances, pending: '-0.5' } };
        const view = render(
            <AddressHeader
                coin="BTC"
                address={ADDRESS}
                info={waiting}
                network={mainnet}
                priceRound={{ prices: { 'BTC/USD': '61234' } }}
            />,
        );
        const row = view.getByText('Pending', { selector: 'dt' }).parentElement;

        expect(row.querySelector('dd').textContent).toBe('-0.5 BTC-$30,617.00');
    });

    it('reads another token holding under one cent as under one cent', () => {
        const view = render(
            <BalancesPanel
                balances={{ data: [{ tick: 'TOK', amount: '1', coin_price: '0.00000001', decimals: 8 }], total: 1 }}
                coin="BTC"
                network={mainnet}
                priceRound={{ prices: { 'BTC/USD': '100' } }}
            />,
        );

        expect(within(view.getAllByRole('row')[1]).getAllByRole('cell')[4].textContent).toBe('<$0.01');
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
                { query: { limit: 500 } },
            ],
            ['addressPending', { COIN: 'TBTC', ADDRESS }, { query: { view: 'summary' } }],
            ['priceSnapshots', { COIN: 'TBTC' }, { query: { limit: 100 } }],
            [
                'addressDispensers',
                { COIN: 'TBTC', QUERY: ADDRESS },
                { query: { open: 1, sortorder: 'asc', limit: 100 } },
            ],
        ]);
        expect(client.readNetwork.mock.calls).toEqual([['TBTC']]);
        expect(client.readCount).toHaveBeenNthCalledWith(
            1,
            'addressHistory',
            { COIN: 'TBTC', QUERY: ADDRESS },
        );
        expect(screen.getByRole('tab', { name: 'Balances' }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getAllByText('6 tokens')).toHaveLength(2);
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
            { query: { limit: 500 } },
        );
        expect(client.readCount).toHaveBeenCalledWith(
            'addressHistory',
            { COIN: 'TDOGE', QUERY: ADDRESS },
        );
    });
});
