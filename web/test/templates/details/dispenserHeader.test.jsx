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
    current_expiration: 4102444800,
    payment_limits: { blocked_by: null, changing: false, buyers: [] },
    state: Object.freeze({ status: 'open', give_remaining: '29' }),
});

afterEach(cleanup);

function answer(count) {
    const { state, get_address: address, ...row } = machine;
    return {
        data: Array.from({ length: count }, (_, index) => ({
            ...row,
            action_index: String(3032 + index),
            address,
            current_status: state.status,
            escrow_remaining: state.give_remaining,
        })),
        total: count,
    };
}

function stubClient({ machines = 2, pending = 0, rejectPending = false } = {}) {
    return {
        read: vi.fn((endpoint) => {
            if (endpoint === 'addressDispensers') return Promise.resolve(answer(machines));
            if (rejectPending) return Promise.reject(new Error('mempool unavailable'));
            return Promise.resolve({ total: pending });
        }),
        readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
    };
}

describe('DispenserHeader', () => {
    it('renders the configured ticket through DetailPage', async () => {
        const dispenserConfig = configs.find(({ type }) => type === 'dispenser');

        const client = {
            read: vi.fn((endpoint) => {
                if (endpoint === 'action') return Promise.resolve(machine);
                if (endpoint === 'addressDispensers') return Promise.resolve(answer(2));
                if (endpoint === 'addressMempool') return Promise.resolve({ total: 0 });
                if (endpoint === 'dispenserDispenses') {
                    return Promise.resolve({ data: [], total: 0 });
                }
                return Promise.reject(new Error(`Unexpected endpoint: ${endpoint}`));
            }),
            readNetwork: vi.fn(() => Promise.resolve({ coin: {}, network: { time: Math.floor(Date.now() / 1000) } })),
        };

        expect(dispenserConfig.headerComponent).toBe(DispenserHeader);
        render(
            <DetailPage
                coin="TDOGE"
                query={machine.action_index}
                pageConfig={dispenserConfig}
                client={client}
            />,
        );

        expect(await screen.findByText('Send exactly')).toBeTruthy();
        expect(screen.getAllByRole('link', { name: machine.give_tick }).map((link) => link.getAttribute('href')))
            .toEqual(Array(2).fill(`/TDOGE/token/${encodeURIComponent(machine.give_tick)}`));
        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'addressDispensers',
            { COIN: 'TDOGE', QUERY: machine.get_address },
            { query: { open: 1, sortorder: 'asc', limit: 100 }, signal: expect.any(AbortSignal) },
        ));
        expect(client.read).toHaveBeenCalledWith(
            'addressMempool',
            { COIN: 'TDOGE', QUERY: machine.get_address },
            { signal: expect.any(AbortSignal) },
        );
    });

    it('keeps DetailHeader for a non-dispenser detail config', async () => {
        const otherConfig = {
            type: 'fixture',
            endpoint: 'fixture',
            params: () => ({}),
            header: (data) => ({ title: data.title }),
            tabs: [],
        };
        const client = { read: vi.fn(() => Promise.resolve({ title: 'Shared detail header' })) };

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

        expect(screen.getByText('29 purchases left')).toBeTruthy();
        expect(screen.queryByText('Send exactly')).toBeNull();
        expect(await screen.findByText('Send exactly')).toBeTruthy();
        expect(screen.getAllByText('0 sold')).toHaveLength(2);
        expect(screen.getByText('Send exactly')).toBeTruthy();
        expect(screen.getByText('0.00001929 DOGE')).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Payment address QR code' })).toBeTruthy();
        expect(screen.getAllByRole('link', { name: '*TW1ZZLERS*' }).map((link) => link.getAttribute('href')))
            .toEqual(Array(2).fill(`/TDOGE/token/${encodeURIComponent(machine.give_tick)}`));
        expect(screen.getByText(
            'This address has 2 open dispensers. One payment can buy from more than one.',
        )).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);
        expect(client.read).toHaveBeenCalledWith(
            'addressDispensers',
            { COIN: 'TDOGE', QUERY: machine.get_address },
            { query: { open: 1, sortorder: 'asc', limit: 100 }, signal: expect.any(AbortSignal) },
        );
        expect(client.read).toHaveBeenCalledWith(
            'addressMempool',
            { COIN: 'TDOGE', QUERY: machine.get_address },
            { signal: expect.any(AbortSignal) },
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

        expect(await screen.findByText('This address has 1 open dispenser.')).toBeTruthy();
        expect(screen.queryByText(/One payment can/)).toBeNull();
    });

    it('shows a dash for pending when the mempool read fails', async () => {
        const client = stubClient({ machines: 1, rejectPending: true });

        render(<DispenserHeader data={{ ...machine, get_tick: 'PAY' }} coin="TDOGE" client={client} />);

        await waitFor(() => expect(screen.getByText('– pending')).toBeTruthy());
        expect(screen.getByText('This address has 1 open dispenser.')).toBeTruthy();
        expect(client.read).toHaveBeenCalledTimes(2);
    });
});
