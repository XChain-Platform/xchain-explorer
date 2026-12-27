// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PendingTransaction } from '../../src/pages/tx/PendingTransaction.jsx';

const HASH = 'a'.repeat(64);
const SOURCE = 'source-address';

afterEach(cleanup);

function fixture(count) {
    const credits = Array.from({ length: count }, (_, index) => ({
        address: `recipient-${String(index).padStart(5, '0')}`,
        tick: 'TOK',
        amount: '1',
    }));
    const debits = credits.map(() => ({ address: SOURCE, tick: 'TOK', amount: '1' }));
    const data = `SEND|1|TOK|${credits.map((leg) => `${leg.amount}|${leg.address}`).join('|')}|memo`;
    return {
        tx_hash: HASH,
        state: 'unconfirmed',
        block_index: null,
        block_time: null,
        source: SOURCE,
        action: 'SEND',
        action_index: null,
        data,
        first_seen: 1_700_000_000,
        pending: { credits, debits },
        indexer: { last_block: 1, decoder_tip: 1, state: 'healthy', wait_clears_at: null },
    };
}

function bytes(value) {
    return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function draw(state) {
    const start = performance.now();
    const view = render(<PendingTransaction coin="TBTC" now={1_700_000_100} state={state} />);
    const drawMs = performance.now() - start;
    const table = view.getByRole('table');
    return {
        drawMs,
        nodeCount: view.container.querySelectorAll('*').length,
        partyRows: within(table).getAllByRole('row').length - 1,
        unmount: view.unmount,
    };
}

describe('pending transaction scale', () => {
    it('reloads and clamps the URL page with one opening request', async () => {
        window.history.replaceState(null, '', '/TBTC/tx/hash?page=999&rows=10');
        const full = fixture(4310);
        const state = {
            ...full,
            compact: true,
            data: undefined,
            pending: { credits: full.pending.credits.slice(0, 10), debits: [] },
            pending_counts: { credits: 4310, debits: 4310 },
            recipient_count: 4310,
            recipient_total: '4310',
            recipient_tick: 'TOK',
        };
        const client = { read: vi.fn(async (endpoint, params, options) => {
            const page = Number(options.query.page);
            return {
                data: full.pending.credits.slice((page - 1) * 10, page * 10),
                total: 4310,
            };
        }) };
        render(<PendingTransaction client={client} coin="TBTC" now={1_700_000_100} state={state} />);

        await waitFor(() => expect(screen.getAllByText('Page 431 of 431')).toHaveLength(2));
        expect(client.read).toHaveBeenCalledTimes(1);
        expect(client.read.mock.calls[0][2].query.page).toBe(431);
        expect(Object.fromEntries(new URLSearchParams(window.location.search)))
            .toMatchObject({ page: '431', rows: '10' });
    });

    it('puts page turns in the address bar', async () => {
        window.history.replaceState(null, '', '/TBTC/tx/hash');
        const full = fixture(20);
        const state = {
            ...full,
            compact: true,
            data: undefined,
            pending: { credits: full.pending.credits.slice(0, 10), debits: [] },
            pending_counts: { credits: 20, debits: 20 },
            recipient_count: 20,
            recipient_total: '20',
            recipient_tick: 'TOK',
        };
        const client = { read: vi.fn(async (endpoint, params, options) => ({
            data: full.pending.credits.slice((options.query.page - 1) * 10, options.query.page * 10),
            total: 20,
        })) };
        render(<PendingTransaction client={client} coin="TBTC" now={1_700_000_100} state={state} />);
        await waitFor(() => expect(screen.getAllByText('Page 1 of 2')).toHaveLength(2));

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(screen.getAllByText('Page 2 of 2')).toHaveLength(2));
        expect(Object.fromEntries(new URLSearchParams(window.location.search)))
            .toMatchObject({ page: '2', rows: '10' });

        await act(async () => {
            const moved = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }));
            window.history.back();
            await moved;
        });
        await waitFor(() => expect(screen.getAllByText('Page 1 of 2')).toHaveLength(2));
        expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({});
    });

    it('draws one compact page and requests only the selected next page', async () => {
        const full = fixture(4310);
        const state = {
            ...full,
            compact: true,
            data: undefined,
            data_preview: full.data.slice(0, 512),
            data_length: full.data.length,
            pending: { credits: full.pending.credits.slice(0, 10), debits: [] },
            pending_counts: { credits: 4310, debits: 4310 },
            recipient_count: 4310,
            recipient_total: '4310',
            recipient_tick: 'TOK',
        };
        const client = { read: vi.fn(async (endpoint, params, options) => {
            const page = Number(options.query.page);
            return {
                compact: true,
                data: full.pending.credits.slice((page - 1) * 10, page * 10),
                total: 4310,
            };
        }) };
        render(<PendingTransaction client={client} coin="TBTC" now={1_700_000_100} state={state} />);

        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));
        expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(11);
        expect(screen.getAllByText('Page 1 of 431')).toHaveLength(2);
        expect(client.read).toHaveBeenCalledWith('txState', { COIN: 'TBTC', HASH }, {
            query: { view: 'rows', section: 'credits', limit: 10, page: 1 },
        });
        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getAllByTitle('recipient-00010').length).toBeGreaterThan(0));
        expect(client.read).toHaveBeenCalledWith('txState', { COIN: 'TBTC', HASH }, {
            query: { view: 'rows', section: 'credits', limit: 10, page: 2 },
        });
    });

    it('keeps mounted page content constant at 16,299 recipients and reports answer sizes', () => {
        const medium = fixture(570);
        const mediumDraw = draw(medium);
        mediumDraw.unmount();

        const state = fixture(16_299);
        const largeDraw = draw(state);
        const txStateBytes = bytes(state);
        const mempoolBytes = bytes({
            data: [{
                tx_hash: state.tx_hash,
                source: state.source,
                action: state.action,
                data: state.data,
                first_seen: state.first_seen,
            }],
            total: 1,
        });

        expect(largeDraw.partyRows).toBe(10);
        expect(largeDraw.nodeCount).toBe(mediumDraw.nodeCount);
        expect(document.body.textContent).toContain('Page 1 of 1,630');
        console.info('PENDING_SCALE', JSON.stringify({
            recipients: 16_299,
            payloadCharacters: state.data.length,
            txStateBytes,
            mempoolBytes,
            drawMs: Number(largeDraw.drawMs.toFixed(2)),
            mediumDrawMs: Number(mediumDraw.drawMs.toFixed(2)),
            nodeCount: largeDraw.nodeCount,
            partyRows: largeDraw.partyRows,
        }));
    });
});
