// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { listQuery } from '../../src/lists/listPaging.js';

afterEach(cleanup);

const endpoint = 'checkpointsRange';
const params = { COIN: 'TBTC' };

function clientWithRows() {
    return { read: vi.fn().mockResolvedValue([]) };
}

function renderTab(client, tab, record = null) {
    return render(
        <ListTab
            client={client}
            columns={[]}
            params={params}
            record={record}
            tab={{ key: 'checkpoints', label: 'Checkpoints', endpoint, ...tab }}
        />,
    );
}

describe('ListTab query options', () => {
    it('reads an unpaged tab with a query derived from params and record', async () => {
        const client = clientWithRows();
        const query = vi.fn((base, record) => ({
            from: record.block_index - 25,
            to: record.block_index + 25,
        }));
        const record = { block_index: 164616 };

        renderTab(client, { unpaged: true, query }, record);

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            endpoint,
            params,
            { query: { from: 164591, to: 164641 } },
        ));
        expect(query).toHaveBeenCalledWith(params, record);
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('merges a static query ahead of paging values', async () => {
        const client = clientWithRows();

        renderTab(client, { query: { kind: 'x' } });

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            endpoint,
            params,
            { query: { kind: 'x', ...listQuery(1) } },
        ));
    });

    it('keeps empty query answers out of unpaged read options', async () => {
        const client = clientWithRows();

        renderTab(client, { unpaged: true, query: () => ({}) });

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(endpoint, params, undefined));
    });

    it('ignores query answers that are not plain objects', async () => {
        const client = clientWithRows();

        renderTab(client, { unpaged: true, query: () => ['from', 'to'] });

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(endpoint, params, undefined));
    });

    it('keeps the existing paged read options when query is absent', async () => {
        const client = clientWithRows();

        renderTab(client, {});

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            endpoint,
            params,
            { query: listQuery(1) },
        ));
    });

    it('reads again when a record changes the query answer', async () => {
        const client = clientWithRows();
        const query = (_base, record) => ({
            from: record.block_index - 25,
            to: record.block_index + 25,
        });
        const { rerender } = renderTab(
            client,
            { unpaged: true, query },
            { block_index: 164616 },
        );
        await waitFor(() => expect(client.read).toHaveBeenCalledTimes(1));

        rerender(
            <ListTab
                client={client}
                columns={[]}
                params={params}
                record={{ block_index: 200 }}
                tab={{ key: 'checkpoints', label: 'Checkpoints', endpoint, unpaged: true, query }}
            />,
        );

        await waitFor(() => expect(client.read).toHaveBeenNthCalledWith(
            2,
            endpoint,
            params,
            { query: { from: 175, to: 225 } },
        ));
    });
});
