// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AnchorRowsPage } from '../../../src/pages/anchorRows/AnchorRowsPage.jsx';

const ROOT = 'ab'.repeat(32);
const TXID = 'cd'.repeat(32);
const PARAMS = { COIN: 'TDOGE', NETWORK: 'testnet', ROW_ROOT: ROOT };

function rows(start, count) {
    return Array.from({ length: count }, (_, offset) => {
        const leafIndex = start + offset;
        return {
            kind: leafIndex % 2 === 0 ? 'match' : 'order',
            leaf_index: leafIndex,
            row_json: `{"row":${leafIndex}}`,
        };
    });
}

function payload(start, count, rowCount = count) {
    return {
        batch: {
            network: 'testnet',
            row_root: ROOT,
            row_count: rowCount,
            match_count: 2,
            batch_seq: 7,
            anchor_txid: TXID,
        },
        rows: rows(start, count),
    };
}

function renderPage(client) {
    return render(
        <AnchorRowsPage
            anchorNetwork="testnet"
            client={client}
            coin="TDOGE"
            rowRoot={ROOT}
        />,
    );
}

afterEach(cleanup);

describe('AnchorRowsPage', () => {
    it('renders the legacy summary and row fields in order with one read', async () => {
        const client = { read: vi.fn().mockResolvedValue(payload(0, 2)) };
        const view = renderPage(client);

        expect(await screen.findByRole('heading', { name: 'Anchored Archive Rows' })).toBeTruthy();
        expect([...view.container.querySelectorAll('dt')].map((node) => node.textContent)).toEqual([
            'Network', 'Row Root', 'Row Count', 'Match Count', 'Batch Seq', 'Anchor',
        ]);
        const table = screen.getByRole('table');
        expect(within(table).getAllByRole('columnheader').map((node) => node.textContent)).toEqual([
            'Leaf', 'Kind', 'Exact Row JSON', '',
        ]);
        expect(within(table).getByText('{"row":0}')).toBeTruthy();
        expect(screen.getByText(ROOT).textContent).toBe(ROOT);
        const anchor = screen.getByRole('link', { name: TXID });
        expect(anchor.textContent).toBe(TXID);
        expect(anchor.getAttribute('href')).toBe(`/TDOGE/anchor/${TXID}`);
        expect(within(table).getAllByRole('link', { name: 'Proof' })[0].getAttribute('href'))
            .toBe(`/TDOGE/api/proof/anchor-row/testnet/${ROOT}/0`);
        expect(client.read).toHaveBeenCalledOnce();
        expect(client.read).toHaveBeenCalledWith('anchor_rows', PARAMS);
    });

    it('renders the legacy table headers for a batch without rows', async () => {
        const client = { read: vi.fn().mockResolvedValue(payload(0, 0, 0)) };
        renderPage(client);

        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((node) => node.textContent)).toEqual([
            'Leaf', 'Kind', 'Exact Row JSON', '',
        ]);
        expect(within(table).getAllByRole('row')).toHaveLength(1);
        expect(client.read).toHaveBeenCalledOnce();
    });

    it('shows API error text for a 404 instead of the not-found state', async () => {
        const error = Object.assign(new Error('missing'), {
            status: 404,
            body: { error: 'Archive root was not found' },
        });
        const client = { read: vi.fn().mockRejectedValue(error) };
        renderPage(client);

        expect(await screen.findByText('Archive root was not found')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'Page not found' })).toBeNull();
        expect(client.read).toHaveBeenCalledOnce();
    });

    it('uses the legacy fallback when an API failure has no error text', async () => {
        const client = { read: vi.fn().mockRejectedValue(new Error('network failed')) };
        renderPage(client);

        expect(await screen.findByText('Could not load anchored rows')).toBeTruthy();
        expect(screen.queryByText('network failed')).toBeNull();
    });

    it('renders a null anchor as the legacy hyphen', async () => {
        const response = payload(0, 1);
        response.batch.anchor_txid = null;
        const client = { read: vi.fn().mockResolvedValue(response) };
        const view = renderPage(client);

        await screen.findByRole('heading', { name: 'Anchored Archive Rows' });
        const labels = [...view.container.querySelectorAll('dt')];
        const anchorLabel = labels.find((node) => node.textContent === 'Anchor');
        expect(anchorLabel?.nextElementSibling?.textContent).toBe('-');
    });

    it('appends the second 100-row cursor page with one read per step', async () => {
        const client = { read: vi.fn((endpoint, params, options) => Promise.resolve(
            options ? payload(100, 100, 200) : payload(0, 100, 200),
        )) };
        renderPage(client);

        expect(await screen.findByText('{"row":99}')).toBeTruthy();
        expect(client.read).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

        expect(await screen.findByText('{"row":199}')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
        expect(client.read).toHaveBeenCalledTimes(2);
        expect(client.read).toHaveBeenLastCalledWith(
            'anchor_rows',
            PARAMS,
            { query: { after: 99 } },
        );
        await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(201));
    });
});
