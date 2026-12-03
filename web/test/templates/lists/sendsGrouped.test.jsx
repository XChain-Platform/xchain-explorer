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
    it('renders one row per action and summarizes a 1,000-recipient send', async () => {
        const rows = [
            sendLeg(3, address('single'), '5'),
            ...Array.from({ length: 1_000 }, (_, index) => (
                sendLeg(2, address(`recipient${index}`))
            )),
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
        expect(grouped[1].details.sends).toHaveLength(1_000);
        expect(grouped[1].details.sends[999]).toEqual({
            amount: '1',
            destination: address('recipient999'),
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
        expect(screen.getByTitle('sent 1,000 TOKEN to 1,000 recipients')).toBeTruthy();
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
        expect(within(table).getAllByRole('row')).toHaveLength(26);
    });
});
