// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/swapsAndCoinpay.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const TIME = '2025-01-01 00:00 UTC';
const EXPIRATION = '2030-01-01 00:00 UTC';

const CASES = Object.freeze([
    {
        path: 'swaps',
        endpoint: 'swaps',
        columns: ['Block', 'Time', 'Source', 'Give Token', 'Give Amount', 'Get Token', 'Get Amount', 'View'],
        row: {
            action_index: '109',
            block_index: '101',
            timestamp: '1735689600',
            source: 'tb1qswap',
            give_tick: 'GIVE',
            give_coin: 'BTC',
            give_amount: '1234.5',
            get_tick: 'GET',
            get_coin: 'LTC',
            get_amount: '6.75',
        },
        cells: ['101', TIME, 'tb1qswap', 'GIVE', '1,234.5', 'GET', '6.75', 'View'],
        links: {
            GIVE: '/TBTC/token/GIVE',
            GET: '/TLTC/token/GET',
            'View action 109': '/TBTC/action/109',
        },
    },
    {
        path: 'swap_matches',
        endpoint: 'swapMatches',
        columns: ['Block', 'Time', 'Give Swap', 'Get Swap', 'View'],
        row: {
            action_index: '203',
            block_index: '102',
            timestamp: '1735689600',
            give_coin: 'BTC',
            give_action_index: '201',
            get_coin: 'LTC',
            get_action_index: '202',
        },
        cells: ['102', TIME, 'BTC-201', 'LTC-202', 'View'],
        links: {
            'BTC-201': '/TBTC/action/201',
            'LTC-202': '/TLTC/action/202',
            'View action 203': '/TBTC/action/203',
        },
    },
    {
        path: 'swap_expires',
        endpoint: 'swapExpires',
        columns: ['Block', 'Time', 'Source', 'Swap', 'View'],
        row: {
            action_index: '309',
            block_index: '103',
            timestamp: '1735689600',
            source: 'tb1qexpire',
            swap_action_index: '301',
        },
        cells: ['103', TIME, 'tb1qexpire', '301', 'View'],
        links: {
            '301': '/TBTC/action/301',
            'View action 309': '/TBTC/action/309',
        },
    },
    {
        path: 'swap_cancels',
        endpoint: 'swapCancels',
        columns: ['Block', 'Time', 'Source', 'Swap', 'Memo', 'View'],
        row: {
            action_index: '409',
            block_index: '104',
            timestamp: '1735689600',
            source: 'tb1qcancel',
            swap_action_index: '401',
            memo: 'cancel fixture',
        },
        cells: ['104', TIME, 'tb1qcancel', '401', 'cancel fixture', 'View'],
        links: {
            '401': '/TBTC/action/401',
            'View action 409': '/TBTC/action/409',
        },
    },
    {
        path: 'swap_edits',
        endpoint: 'swapEdits',
        columns: [
            'Block',
            'Time',
            'Source',
            'Swap',
            'Expiration',
            'Allow List',
            'Block List',
            'Memo',
            'View',
        ],
        row: {
            action_index: '509',
            block_index: '105',
            timestamp: '1735689600',
            source: 'tb1qedit',
            swap_action_index: '501',
            expiration: '1893456000',
            allow_list: '502',
            block_list: '0',
            memo: 'edit fixture',
        },
        cells: [
            '105',
            TIME,
            'tb1qedit',
            '501',
            EXPIRATION,
            '502',
            'Removed',
            'edit fixture',
            'View',
        ],
        links: {
            '501': '/TBTC/action/501',
            '502': '/TBTC/action/502',
            'View action 509': '/TBTC/action/509',
        },
    },
    {
        path: 'coinpay_obligations',
        endpoint: 'coinpayObligations',
        columns: ['Block', 'Payer', 'Payee', 'Coin', 'Amount Owed', 'Expires', 'Status', 'View'],
        row: {
            action_index: '609',
            block_index: '106',
            payer_address: 'tb1qpayer0000000000000000000000000000payer',
            payee_address: 'tb1qpayee0000000000000000000000000000payee',
            coin: 'DOGE',
            coin_amount: '42.25',
            expiration: '1893456000',
            coinpay_status: 'pending',
        },
        cells: ['106', 'tb1qpa…0payer', 'tb1qpa…0payee', 'DOGE', '42.25', EXPIRATION, 'pending', 'View'],
        links: {
            tb1qpayer0000000000000000000000000000payer: '/TBTC/address/tb1qpayer0000000000000000000000000000payer',
            tb1qpayee0000000000000000000000000000payee: '/TBTC/address/tb1qpayee0000000000000000000000000000payee',
            'View action 609': '/TBTC/action/609',
        },
    },
    {
        path: 'coinpays',
        endpoint: 'coinpays',
        columns: ['Block', 'Time', 'Source', 'Obligation', 'Amount', 'TXID', 'Vout', 'View'],
        row: {
            action_index: '709',
            block_index: '107',
            timestamp: '1735689600',
            source: 'tb1qsettler',
            obligation_action_index: '701',
            coin_amount: '99.5',
            txid: 'abc123fixture',
            vout: '7',
        },
        cells: ['107', TIME, 'tb1qsettler', '701', '99.5', 'abc123fixture', '7', 'View'],
        links: {
            '701': '/TBTC/action/701',
            'View action 709': '/TBTC/action/709',
        },
    },
    {
        path: 'coinpay_expires',
        endpoint: 'coinpayExpires',
        columns: ['Block', 'Time', 'Obligation', 'View'],
        row: {
            action_index: '809',
            block_index: '108',
            timestamp: '1735689600',
            obligation_action_index: '801',
        },
        cells: ['108', TIME, '801', 'View'],
        links: {
            '801': '/TBTC/action/801',
            'View action 809': '/TBTC/action/809',
        },
    },
]);

beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('xchain-explorer.pref.time', 'utc');
});

afterEach(cleanup);

describe('swaps and Coinpay list configs', () => {
    it('registers every Data menu path with its endpoint', () => {
        expect(configs.map(({ path, endpoint }) => ({ path, endpoint }))).toEqual(
            CASES.map(({ path, endpoint }) => ({ path, endpoint })),
        );
    });

    it.each(CASES)('renders every $path schema field through ListPage', async (testCase) => {
        const config = configs.find(({ path }) => path === testCase.path);
        const fixture = schemaFixture(config.endpoint, { total: 1, data: [testCase.row] });
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(testCase.columns);
        expect(within(table).getAllByRole('cell').map((cell) => cell.textContent.trim()))
            .toEqual(testCase.cells);
        for (const [name, href] of Object.entries(testCase.links)) {
            expect(within(table).getByRole('link', { name }).getAttribute('href')).toBe(href);
        }
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });
});
