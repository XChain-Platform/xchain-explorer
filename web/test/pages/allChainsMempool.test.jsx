// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AllChainsMempoolPage } from '../../src/pages/mempool/AllChainsMempoolPage.jsx';
import { loadAllMempool } from '../../src/pages/mempool/mempoolData.js';
import { setPreference } from '../../src/shell/preferences.js';

const COINS = ['BTC', 'DOGE', 'LTC'];

function row(coin, index, firstSeen) {
    return {
        action: 'SEND',
        data: `SEND|0|TOK|1|${coin}-destination`,
        first_seen: firstSeen,
        source: `${coin}-source`,
        tx_hash: `${coin}-${index}`,
    };
}

function clientFor(data, failures = new Set()) {
    return { read: vi.fn((endpoint, { COIN }, options = {}) => {
        if (failures.has(COIN)) return Promise.reject(new Error(`${COIN} unavailable`));
        if (endpoint === 'pending') return Promise.resolve({ data: [], total: 0 });
        const limit = Number(options.query?.limit) || 10;
        const page = Number(options.query?.page) || 1;
        const rows = data[COIN] ?? [];
        return Promise.resolve({
            data: rows.slice((page - 1) * limit, page * limit),
            total: rows.length,
        });
    }) };
}

afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
});

describe('all-chains mempool data', () => {
    it('sorts every chain together, newest first', async () => {
        const data = {
            BTC: [row('BTC', 0, 30), row('BTC', 1, 90)],
            DOGE: [row('DOGE', 0, 80)],
            LTC: [row('LTC', 0, 70)],
        };
        const result = await loadAllMempool(clientFor(data), COINS);
        expect(result.rows.map(({ tx_hash }) => tx_hash)).toEqual(['BTC-1', 'DOGE-0', 'LTC-0', 'BTC-0']);
    });

    it('finds the newest rows of a chain served out of time order', async () => {
        const data = { DOGE: Array.from({ length: 450 }, (_, index) => row('DOGE', index, index)) };
        const client = clientFor(data);
        const result = await loadAllMempool(client, COINS);
        expect(result.rows).toHaveLength(450);
        expect(result.rows[0].tx_hash).toBe('DOGE-449');
        expect(client.read).toHaveBeenCalledTimes(10);
    });

    it('keeps successful chains and names a failed or timed-out chain', async () => {
        const data = { BTC: [row('BTC', 0, 30)], LTC: [row('LTC', 0, 20)] };
        const failed = await loadAllMempool(clientFor(data, new Set(['DOGE'])), COINS);
        expect(failed.rows.map(({ coin }) => coin)).toEqual(['BTC', 'LTC']);
        expect(failed.missing).toEqual(['DOGE']);

        const slow = clientFor(data);
        slow.read.mockImplementation((endpoint, { COIN }, options) => (
            COIN === 'DOGE' ? new Promise(() => {}) : clientFor(data).read(endpoint, { COIN }, options)
        ));
        const timed = await loadAllMempool(slow, COINS, 5);
        expect(timed.rows.map(({ coin }) => coin)).toEqual(['BTC', 'LTC']);
        expect(timed.missing).toEqual(['DOGE']);
    });

    it('stops at five pages a chain and names the chain that has more', async () => {
        const data = { DOGE: Array.from({ length: 500 }, (_, index) => row('DOGE', index, index)) };
        const client = clientFor({ ...data, DOGE: [...data.DOGE, ...data.DOGE] });
        const result = await loadAllMempool(client, COINS);
        expect(result.capped).toEqual(['DOGE']);
        expect(client.read).toHaveBeenCalledTimes(10);
    });

    it.each([2, 40])('uses a fixed number of chain reads for %i rows per chain', async (count) => {
        const data = Object.fromEntries(COINS.map((coin, chain) => [coin,
            Array.from({ length: count }, (_, index) => row(coin, index, 1000 - chain - index * 3)),
        ]));
        const client = clientFor(data);
        await loadAllMempool(client, COINS);
        expect(client.read).toHaveBeenCalledTimes(6);
    });
});

describe('all-chains mempool page', () => {
    it('reads only on a push, and holds a burst of pushes to one read in ten seconds', async () => {
        vi.useFakeTimers();
        const pushes = [];
        const liveFeed = { subscribe: (coin, channel, id, handler) => {
            pushes.push(handler);
            return () => {};
        } };
        const client = clientFor({ BTC: [row('BTC', 0, 30)] });
        render(<AllChainsMempoolPage client={client} network="mainnet" liveFeed={liveFeed} />);
        const after = async (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
        await after(60_000);
        expect(client.read).toHaveBeenCalledTimes(6);

        await act(async () => pushes[0]());
        await after(0);
        expect(client.read).toHaveBeenCalledTimes(12);
        for (let second = 0; second < 9; second += 1) {
            await act(async () => pushes[1]());
            await after(1_000);
        }
        expect(client.read).toHaveBeenCalledTimes(12);
        await after(1_000);
        expect(client.read).toHaveBeenCalledTimes(18);
        vi.useRealTimers();
    });

    it('adds a chain column, uses each row chain in links, and reports an outage', async () => {
        setPreference('rows', 10);
        window.history.replaceState(null, '', '/mainnet/mempool');
        const data = { BTC: [row('BTC', 0, 30)], LTC: [row('LTC', 0, 20)] };
        render(<AllChainsMempoolPage
            client={clientFor(data, new Set(['DOGE']))}
            network="mainnet"
        />);

        await screen.findByRole('table');
        expect(within(screen.getByRole('table')).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(['Chain', 'Status', 'Time', 'Action', 'Source', 'Details', 'Transaction', 'View']);
        expect(await screen.findByText('Dogecoin is unavailable.')).toBeTruthy();
        await waitFor(() => expect(within(screen.getByRole('table'))
            .getAllByRole('link', { name: 'View transaction' }))
            .toHaveLength(2));
        expect(within(screen.getByRole('table')).getAllByRole('link', { name: 'View transaction' })
            .map((link) => link.getAttribute('href'))).toEqual(['/BTC/tx/BTC-0', '/LTC/tx/LTC-0']);
    });

    it('restores a merged page on reload and Back', async () => {
        setPreference('rows', 10);
        window.history.replaceState(null, '', '/mainnet/mempool');
        const data = Object.fromEntries(COINS.map((coin, chain) => [coin,
            Array.from({ length: 5 }, (_, index) => row(coin, index, 100 - chain - index * 3)),
        ]));
        const client = clientFor(data);
        const open = () => render(<AllChainsMempoolPage client={client} network="mainnet" />);
        const page = async (number) => waitFor(() => (
            expect(screen.getAllByText(`Page ${number} of 2`)).toHaveLength(2)
        ));
        const hashes = () => [...screen.getByRole('table').querySelectorAll('span[title]')]
            .map((node) => node.getAttribute('title'))
            .filter((title) => /^(BTC|DOGE|LTC)-\d+$/.test(title));

        open();
        await page(1);
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await page(2);
        const second = hashes();
        expect(new URLSearchParams(window.location.search).get('page')).toBe('2');

        cleanup();
        open();
        await page(2);
        expect(hashes()).toEqual(second);

        await act(async () => {
            window.history.back();
            await new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
        });
        await page(1);
        expect(hashes()).toHaveLength(10);
    });
});
