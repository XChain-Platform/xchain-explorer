// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../src/api/client.js';
import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { DispenserHeader } from '../../../src/templates/details/DispenserHeader.jsx';
import { configs } from '../../../src/templates/details/trading.js';

const machine = Object.freeze({
    action_index: '3032',
    block_index: '67933800',
    source: 'nmUN3SanVendingOwner',
    get_address: 'nWPaymentAddress3032',
    give_tick: '*TW1ZZLERS*',
    give_amount: '1',
    give_escrow: '29',
    get_amount: '0.00001929',
    get_coin: 'DOGE',
    status: 'valid',
    state: Object.freeze({ status: 'open', give_remaining: '29' }),
});

afterEach(cleanup);

function stubClient({ machines = 2, pending = 0, rejectPending = false } = {}) {
    return {
        read: vi.fn((endpoint) => {
            if (endpoint === 'addressDispensers') return Promise.resolve({ total: machines });
            if (rejectPending) return Promise.reject(new Error('mempool unavailable'));
            return Promise.resolve({ total: pending });
        }),
    };
}

describe('DispenserHeader', () => {
    it('selects the ticket only for the dispenser detail config', async () => {
        const dispenserConfig = configs.find(({ type }) => type === 'dispenser');
        const otherConfig = {
            type: 'fixture',
            endpoint: 'fixture',
            params: () => ({}),
            header: (data) => ({ title: data.title }),
            tabs: [],
        };
        const client = { read: vi.fn(() => Promise.resolve({ title: 'Shared detail header' })) };

        expect(dispenserConfig.headerComponent).toBe(DispenserHeader);
        expect(apiClient.url('addressMempool', {
            COIN: 'TDOGE',
            QUERY: machine.get_address,
        })).toBe(`/TDOGE/api/mempool/${machine.get_address}/address`);
        render(<DetailPage coin="TDOGE" query="fixture" pageConfig={otherConfig} client={client} />);

        expect(await screen.findByRole('heading', { name: 'Shared detail header' })).toBeTruthy();
    });

    it('renders machine 3032 as a ticket and loads both address counts', async () => {
        const client = stubClient();

        render(<DispenserHeader data={machine} coin="TDOGE" client={client} />);

        expect(screen.getByText('29 vends left')).toBeTruthy();
        expect(await screen.findByText('0 pending')).toBeTruthy();
        expect(screen.getAllByText('0 sold')).toHaveLength(2);
        expect(screen.getByText('Send exactly')).toBeTruthy();
        expect(screen.getByText('0.00001929 DOGE')).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Payment address QR code' })).toBeTruthy();
        expect(screen.getByRole('link', { name: '*TW1ZZLERS*' }).getAttribute('href'))
            .toBe(`/TDOGE/token/${encodeURIComponent(machine.give_tick)}`);
        expect(screen.getByText(
            'This address runs 2 vending machines. One payment can trigger more than one.',
        )).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);
        expect(client.read).toHaveBeenCalledWith(
            'addressDispensers',
            { COIN: 'TDOGE', QUERY: machine.get_address },
            { query: { limit: 1 } },
        );
        expect(client.read).toHaveBeenCalledWith(
            'addressMempool',
            { COIN: 'TDOGE', QUERY: machine.get_address },
        );
    });

    it('uses singular copy and omits the multi-payment warning for one machine', async () => {
        render(
            <DispenserHeader
                data={machine}
                coin="TDOGE"
                client={stubClient({ machines: 1 })}
            />,
        );

        expect(await screen.findByText('This address runs 1 vending machine.')).toBeTruthy();
        expect(screen.queryByText(/One payment can trigger more than one/)).toBeNull();
    });

    it('shows a dash for pending when the mempool read fails', async () => {
        const client = stubClient({ machines: 1, rejectPending: true });

        render(<DispenserHeader data={machine} coin="TDOGE" client={client} />);

        await waitFor(() => expect(screen.getByText('– pending')).toBeTruthy());
        expect(screen.getByText('This address runs 1 vending machine.')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);
    });
});
