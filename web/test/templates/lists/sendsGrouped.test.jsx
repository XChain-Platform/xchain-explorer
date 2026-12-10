// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { configs, groupSends } from '../../../src/templates/lists/sends.js';
import { ListPage } from '../../../src/templates/ListPage.jsx';

const address = (suffix) => `tb1q${suffix.padEnd(38, '0')}`;

function sendLeg(actionIndex, destination, amount = '1') {
    return {
        action_index: String(actionIndex),
        amount,
        block_index: '100',
        destination,
        source: address(`source${actionIndex}`),
        status: 'valid',
        tick: 'TOKEN',
        timestamp: '1795834344',
    };
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('grouped Sends list', () => {
    it('keeps the 1,000-leg full-total text in one line when only 10 legs are shown', async () => {
        const fullAction = Array.from({ length: 1_000 }, (_, index) => (
            sendLeg(2, address(`recipient${index}`), index < 330 ? '49' : '48')
        ));
        const baselineClient = { read: vi.fn().mockResolvedValue({ data: fullAction, total: 1 }) };
        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="sends"
                client={baselineClient}
                pageConfig={configs[0]}
            />,
        );
        const baseline = await screen.findByTitle('sent 48,330 TOKEN to 1,000 recipients');
        const baselineText = baseline.getAttribute('title');
        cleanup();

        const rows = [
            sendLeg(3, address('single'), '5'),
            ...fullAction.slice(0, 10).map((row) => ({
                ...row,
                legs_total: '1000',
                leg_total: '48330',
                mixed_tokens: 0,
            })),
            sendLeg(1, address('last'), '2'),
        ];
        const client = { read: vi.fn().mockResolvedValue({ data: rows, total: 3 }) };
        const grouped = groupSends(rows);

        expect(grouped).toHaveLength(3);
        expect(grouped[1]).toMatchObject({
            action_index: '2',
            block_index: '100',
            source: address('source2'),
            status: 'valid',
            tick: 'TOKEN',
        });
        expect(grouped[1].details).toMatchObject({
            legs_total: 1_000,
            leg_total: '48330',
            mixed_tokens: false,
            tick: 'TOKEN',
        });
        expect(grouped[1].details.sends).toHaveLength(10);
        expect(grouped[1].details.sends[9]).toEqual({
            amount: '49',
            destination: address('recipient9'),
            tick: 'TOKEN',
        });

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="sends"
                client={client}
                pageConfig={configs[0]}
            />,
        );

        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('row')).toHaveLength(4);
        expect(within(table).getAllByRole('columnheader').map((header) => header.textContent))
            .toEqual(['Block', 'Time', 'Source', 'Details', 'View']);
        expect(screen.getByTitle(`5 TOKEN to ${address('single')}`)).toBeTruthy();
        const summary = screen.getByTitle(baselineText);
        expect(summary).toBeTruthy();
        expect(summary.closest('td')?.childElementCount).toBe(1);
        expect(screen.queryByText(/more legs/i)).toBeNull();
    });

    it('keeps mixed-token text while using the full recipient count', async () => {
        const rows = Array.from({ length: 10 }, (_, index) => ({
            ...sendLeg(4, address(`mixed${index}`)),
            tick: index % 2 ? 'OTHER' : 'TOKEN',
            legs_total: '12',
            leg_total: null,
            mixed_tokens: 1,
        }));
        const client = { read: vi.fn().mockResolvedValue({ data: rows, total: 1 }) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="sends"
                client={client}
                pageConfig={configs[0]}
            />,
        );

        expect(await screen.findByTitle('sent Multiple tokens to 12 recipients')).toBeTruthy();
        expect(screen.queryByText(/more legs/i)).toBeNull();
    });

    it.each([2, 10])('keeps complete %i-leg text on one line', async (count) => {
        const rows = Array.from({ length: count }, (_, index) => ({
            ...sendLeg(5, address(`complete${index}`)),
            legs_total: String(count),
            leg_total: String(count),
            mixed_tokens: 0,
        }));
        const client = { read: vi.fn().mockResolvedValue({ data: rows, total: 1 }) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="sends"
                client={client}
                pageConfig={configs[0]}
            />,
        );

        expect(await screen.findByTitle(`sent ${count} TOKEN to ${count} recipients`)).toBeTruthy();
        expect(screen.queryByRole('link', { name: /more legs/ })).toBeNull();
    });

    it('caps an ungrouped response at the configured page size', async () => {
        const pageConfig = {
            path: 'custom',
            endpoint: 'custom',
            title: 'Custom',
            columns: [{ label: 'Value', field: 'value' }],
        };
        const data = Array.from({ length: 300 }, (_, value) => ({ value: String(value) }));
        const client = { read: vi.fn().mockResolvedValue({ data, total: data.length }) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path="custom"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('row')).toHaveLength(11);
    });
});
