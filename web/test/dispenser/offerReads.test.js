// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it, vi } from 'vitest';

import { cancellingCautions, expiringCautions } from '../../src/dispenser/dispenser.js';
import { readAccepted, readListPage, readServing } from '../../src/dispenser/offerReads.js';
import { PAY, row, rowsOf } from './overviewPage.jsx';

const BTC = { key: 'coin', code: 'BTC', token: false };
const pepe = { key: 'token PEPE', code: 'PEPE', token: true };
const answers = (body) => ({ read: vi.fn().mockResolvedValue(body) });
const look = (over) => ({ accepts: null, sells: '', order: 'oldest', page: 1, ...over });

describe('the read of what an address accepts', () => {
    const read = (body) => readAccepted(answers(body), 'BTC', PAY);

    it('names the coin and every token with its decimals and its dispensers', async () => {
        await expect(read({
            data: [{ tick: null, decimals: null, dispensers: 3 }, { tick: 'PEPE', decimals: 2, dispensers: '4' }],
            total: 2, sells: 5,
        })).resolves.toEqual({
            currencies: [{ ...BTC, decimals: 8, count: 3 }, { ...pepe, decimals: 2, count: 4 }],
            total: 2, dispensers: 7, sells: 5,
        });
    });

    it('does not count the dispensers when the answer leaves tokens out, and lives without `sells`', async () => {
        await expect(read({ data: [{ tick: null, dispensers: 3 }], total: 1200 }))
            .resolves.toMatchObject({ total: 1200, dispensers: null, sells: null });
    });

    it.each([
        ['no list', {}], ['no total', { data: [] }], ['fewer than it holds', { data: [{ tick: null, dispensers: 1 }], total: 0 }],
        ['nothing of a total', { data: [], total: 3 }], ['a row without a name', { data: [{ dispensers: 1 }], total: 1 }],
        ['an empty name', { data: [{ tick: '', dispensers: 1 }], total: 1 }],
        ['no number of dispensers', { data: [{ tick: null, dispensers: 'many' }], total: 1 }],
    ])('refuses %s', async (name, body) => {
        await expect(read(body)).rejects.toThrow('Unreadable list of what is accepted');
    });
});

describe('the read of who serves a payment', () => {
    const read = (rows, currency = BTC, total = rows.length) => (
        readServing(answers({ data: rows, total }), 'BTC', PAY, currency)
    );

    it('asks for one coin or token, the oldest first', async () => {
        const client = answers({ data: [row(1)], total: 1 });
        await readServing(client, 'BTC', PAY, BTC, 'signal');
        expect(client.read.mock.calls).toEqual([['dispensers', { COIN: 'BTC' }, {
            query: { address: PAY, open: 1, accepts: 'coin', order: 'oldest', limit: 100 }, signal: 'signal',
        }]]);
    });

    it.each([['PEPE', 'PEPE'], ['coin', 'COIN'], ['COIN', 'COIN'], ['Coin', 'Coin']])(
        'asks for the token %s as %s', async (code, accepts) => {
            const client = answers({ data: [], total: 0 });
            await readServing(client, 'BTC', PAY, { key: `token ${code}`, code, token: true });
            expect(client.read.mock.calls[0][2].query.accepts).toBe(accepts);
        },
    );

    it.each([
        ['another address', () => [row(1, { address: 'bc1qother' })]],
        ['another token', () => [row(1), row(2, { get_tick: 'PEPE' })]],
        ['the newest first', () => [row(2), row(1)]],
        ['the same one twice', () => [row(1), row(1)]],
    ])('refuses rows of %s', async (name, rows) => {
        await expect(read(rows())).rejects.toThrow();
    });

    it('refuses a list that leaves out some before the hundredth', async () => {
        await expect(read(rowsOf(12), BTC, 40)).rejects.toThrow('does not answer who serves');
        await expect(read(rowsOf(100), BTC, 101)).resolves.toMatchObject({ total: 101 });
    });
});

describe('the read of one page of dispensers', () => {
    it('asks for what the visitor looks for', async () => {
        const client = answers({ data: [], total: 0 });
        await readListPage(client, 'BTC', PAY, look());
        await readListPage(client, 'BTC', PAY, look({ accepts: pepe, sells: 'RARE', order: 'price', page: 3 }));
        expect(client.read.mock.calls.map(([, , { query }]) => query)).toEqual([
            { address: PAY, open: 1, order: 'oldest', page: 1, limit: 12 },
            { address: PAY, open: 1, order: 'price', page: 3, limit: 12, accepts: 'PEPE', sells: 'RARE' },
        ]);
    });

    it('takes an empty page past the end with its total, and refuses an empty first one', async () => {
        const body = { data: [], total: 13 };
        await expect(readListPage(answers(body), 'BTC', PAY, look({ page: 3 }))).resolves.toEqual({ rows: [], total: 13 });
        await expect(readListPage(answers(body), 'BTC', PAY, look())).rejects.toThrow('Unreadable list');
    });

    it('finds nothing for words the server refuses, and fails for any other refusal', async () => {
        const client = { read: vi.fn().mockRejectedValue(Object.assign(new Error('refused'), { status: 400 })) };
        await expect(readListPage(client, 'BTC', PAY, look({ sells: '^' }))).resolves.toEqual({ rows: [], total: 0 });
        await expect(readListPage(client, 'BTC', PAY, look())).rejects.toThrow('refused');
    });

    it('refuses dispensers of another address', async () => {
        const body = { data: [row(1, { address: 'bc1qother' })], total: 1 };
        await expect(readListPage(answers(body), 'BTC', PAY, look())).rejects.toThrow('another address');
    });
});

describe('a warning about several dispensers of one payment', () => {
    const closing = (count) => rowsOf(count, () => ({ current_status: 'cancelling' }));
    const ending = (count) => rowsOf(count, () => ({ current_expiration: Math.floor(Date.now() / 1000) + 5.5 * 3600 }));

    it.each([
        [1, 'Dispenser #100 is closing. A payment confirmed after it closes buys nothing there.'],
        [2, 'Dispensers #100 and #101 are closing. A payment confirmed after they close buys nothing there.'],
        [3, 'Dispensers #100, #101 and #102 are closing. A payment confirmed after they close buys nothing there.'],
        [20, 'Dispensers #100, #101, #102 and 17 more are closing. A payment confirmed after they close buys nothing there.'],
    ])('stays one sentence with %i that are closing', (count, words) => {
        expect(cancellingCautions([row(1), ...closing(count)], 'BTC')).toEqual([words]);
    });

    it.each([
        [1, 'Dispenser #100 expires in about 5 hours. A payment confirmed after that buys nothing there.'],
        [4, 'Dispensers #100, #101, #102 and 1 more expire within a day. A payment confirmed after that buys nothing there.'],
    ])('stays one sentence with %i that expire soon', (count, words) => {
        expect(expiringCautions([row(1), ...ending(count)])).toEqual([words]);
    });

    it('is not there without a reason', () => {
        expect([...cancellingCautions([row(1)], 'BTC'), ...expiringCautions([row(1)])]).toEqual([]);
    });
});
