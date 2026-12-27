// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import { listQuery } from '../../src/lists/listPaging.js';

afterEach(cleanup);

const params = { COIN: 'TBTC' };
const columns = [{ key: 'name', label: 'Name' }];
const endpoint = 'checkpointList';

function tab(overrides = {}) {
    return { key: 'checkpoints', label: 'Checkpoints', endpoint, ...overrides };
}

describe('ListTab data hooks', () => {
    it('passes the record to functional params and reads with its answer', async () => {
        const record = { contract: 'alpha' };
        const resolveParams = vi.fn((base, current) => ({
            ...base,
            CONTRACT: current.contract,
        }));
        const client = { read: vi.fn().mockResolvedValue([{ name: 'First' }]) };

        render(
            <ListTab
                client={client}
                columns={columns}
                params={params}
                record={record}
                tab={tab({ params: resolveParams })}
            />,
        );

        await screen.findByText('First');
        expect(resolveParams).toHaveBeenCalledWith(params, record);
        expect(client.read).toHaveBeenCalledWith(
            endpoint,
            { COIN: 'TBTC', CONTRACT: 'alpha' },
            { query: listQuery(1) },
        );
    });

    it('maps a custom response and otherwise shows the empty state', async () => {
        const body = {
            checkpoints: [{ name: 'First' }, { name: 'Second' }],
            count: 2,
        };
        const mapResponse = vi.fn((value) => ({
            rows: value.checkpoints,
            total: value.count,
        }));
        const mappedColumns = [
            ...columns,
            {
                key: 'count',
                label: 'Count',
                render: (_row, _index, context) => context.meta.count,
            },
        ];
        const mappedClient = { read: vi.fn().mockResolvedValue(body) };
        const { unmount } = render(
            <ListTab
                client={mappedClient}
                columns={mappedColumns}
                params={params}
                tab={tab({ mapResponse })}
            />,
        );

        await screen.findByText('First');
        expect(screen.getByText('Second')).toBeTruthy();
        expect(screen.getAllByText('2')).toHaveLength(2);
        expect(screen.getAllByText('2 results')).toHaveLength(2);
        expect(mapResponse).toHaveBeenCalledWith(body);

        unmount();
        const plainClient = { read: vi.fn().mockResolvedValue(body) };
        render(
            <ListTab
                client={plainClient}
                columns={columns}
                params={params}
                tab={tab()}
            />,
        );

        expect(await screen.findByText('No checkpoints')).toBeTruthy();
        expect(screen.queryByText('First')).toBeNull();
    });

    it('keeps a known count ahead of a mapped total', async () => {
        const client = { read: vi.fn().mockResolvedValue({ checkpoints: [{ name: 'First' }] }) };

        render(
            <ListTab
                client={client}
                columns={columns}
                count={1}
                params={params}
                tab={tab({ mapResponse: (body) => ({ rows: body.checkpoints, total: 25 }) })}
            />,
        );

        await screen.findByText('First');
        expect(screen.getAllByText('1 result')).toHaveLength(2);
        expect(screen.queryByText('25 results')).toBeNull();
    });

    it('renders local rows unpaged without reading', () => {
        const client = { read: vi.fn() };

        render(
            <ListTab
                client={client}
                columns={columns}
                localRows={[{ name: 'First' }, { name: 'Second' }]}
                params={params}
                tab={tab()}
            />,
        );

        expect(screen.getByText('First')).toBeTruthy();
        expect(screen.getByText('Second')).toBeTruthy();
        expect(screen.getAllByText('2 results')).toHaveLength(2);
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
        expect(client.read).not.toHaveBeenCalled();
    });

    it('uses an embedded response only when it reaches the exact count', async () => {
        const client = { read: vi.fn().mockResolvedValue({
            data: [{ name: 'First complete row' }],
            total: 63,
        }) };

        render(
            <ListTab
                client={client}
                columns={columns}
                count={63}
                params={params}
                response={{ data: [{ name: 'Preview row' }], total: 63 }}
                tab={tab()}
            />,
        );

        expect(screen.getByRole('status').textContent).toBe('Loading checkpoints...');
        expect(screen.queryByText('Preview row')).toBeNull();
        expect(await screen.findByText('First complete row')).toBeTruthy();
        expect(client.read).toHaveBeenCalledWith(endpoint, params, { query: listQuery(1) });
        expect(screen.getAllByText('63 results')).toHaveLength(2);
    });

    it('shows the empty state for empty local rows without reading', () => {
        const client = { read: vi.fn() };

        render(
            <ListTab
                client={client}
                columns={columns}
                localRows={[]}
                params={params}
                tab={tab()}
            />,
        );

        expect(screen.getByText('No checkpoints')).toBeTruthy();
        expect(client.read).not.toHaveBeenCalled();
    });

    it('keeps the default read contract unchanged', async () => {
        const client = { read: vi.fn().mockResolvedValue([{ name: 'First' }]) };

        render(
            <ListTab
                client={client}
                columns={columns}
                params={params}
                tab={tab()}
            />,
        );

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            endpoint,
            params,
            { query: listQuery(1) },
        ));
    });
});
