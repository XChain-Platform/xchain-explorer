// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { actionCell, tokenCell } from '../../../src/lists/cells.jsx';
import { ListPage } from '../../../src/templates/ListPage.jsx';
import { configs } from '../../../src/templates/lists/dispensers.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

vi.mock('../../../src/lists/cells.jsx', async (importOriginal) => {
    const cells = await importOriginal();
    return {
        ...cells,
        actionCell: vi.fn(cells.actionCell),
        tokenCell: vi.fn(cells.tokenCell),
    };
});

const EXPECTED_PAGES = Object.freeze([
    ['dispensers', 'dispensers', 'Dispensers'],
    ['dispenses', 'dispenses', 'Dispenses'],
    ['dispenser_expires', 'dispenserExpires', 'Dispenser Expirations'],
    ['dispenser_closes', 'dispenserCloses', 'Dispenser Closes'],
    ['dispenser_cancels', 'dispenserCancels', 'Dispenser Cancellations'],
    ['dispenser_edits', 'dispenserEdits', 'Dispenser Edits'],
]);

const EXPECTED_COLUMNS = Object.freeze({
    dispensers: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, 'clamp(8rem, 14vw, 9rem)'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, 'clamp(6.5rem, 12vw, 8rem)'],
        ['Source', 'source', 'source', undefined, 'address', undefined, undefined],
        ['Dispensing', 'give_amount', 'give_amount', 'amount', undefined, true, 'clamp(10.25rem, 20vw, 16rem)'],
        ['Cost', 'get_amount', 'get_amount', 'amount', undefined, true, 'clamp(8.25rem, 14vw, 11rem)'],
    ],
    dispenses: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, '7rem'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, '8rem'],
        ['Destination', 'destination', 'destination', undefined, 'address', undefined, undefined],
        ['Dispensed', 'give_amount', 'give_amount', 'amount', undefined, true, '8rem'],
        ['Paid', 'get_amount', 'get_amount', 'amount', undefined, true, '8rem'],
    ],
    dispenser_expires: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, '7rem'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, '8rem'],
        ['Source', 'source', 'source', undefined, 'address', undefined, undefined],
        ['Dispenser', 'dispenser_action_index', 'dispenser_action_index', 'int', 'action', true, '13rem'],
    ],
    dispenser_closes: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, '7rem'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, '8rem'],
        ['Address', 'dispenser_address', 'dispenser_address', undefined, 'address', undefined, undefined],
        ['Dispenser', 'dispenser_action_index', 'dispenser_action_index', 'int', 'action', true, '13rem'],
        ['Give', 'give_amount', 'give_amount', 'amount', undefined, true, '8rem'],
        ['Get', 'get_amount', 'get_amount', 'amount', undefined, true, '8rem'],
        ['Reason', 'close_reason', 'close_reason', undefined, undefined, undefined, undefined],
    ],
    dispenser_cancels: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, '7rem'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, '8rem'],
        ['Source', 'source', 'source', undefined, 'address', undefined, undefined],
        ['Dispenser', 'dispenser_action_index', 'dispenser_action_index', 'int', 'action', true, '13rem'],
        ['Memo', 'memo', 'memo', undefined, undefined, undefined, undefined],
    ],
    dispenser_edits: [
        ['Block', 'block_index', 'block_index', 'int', 'block', true, '7rem'],
        ['Time', 'timestamp', 'timestamp', 'ago', undefined, undefined, '8rem'],
        ['Source', 'source', 'source', undefined, 'address', undefined, undefined],
        ['Dispenser', 'dispenser_action_index', 'dispenser_action_index', 'int', 'action', true, '13rem'],
        ['Escrow', 'give_escrow', 'give_escrow', 'amount', undefined, true, '8rem'],
        ['Expiration', 'expiration', 'expiration', 'ago', undefined, undefined, '8rem'],
        ['Allow List', 'allow_list', 'allow_list', 'int', 'action', true, '8rem'],
        ['Block List', 'block_list', 'block_list', 'int', 'action', true, '8rem'],
        ['Memo', 'memo', 'memo', undefined, undefined, undefined, undefined],
    ],
});

function definition(column) {
    return [
        column.label,
        column.key,
        column.field,
        column.format,
        column.link,
        column.numeric,
        column.width,
    ];
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('dispenser list configs', () => {
    it('builds action and token columns with the shared cell builders', () => {
        expect(actionCell).toHaveBeenCalledWith('Dispenser', 'dispenser_action_index');
        expect(tokenCell.mock.calls).toEqual(expect.arrayContaining([
            ['Dispensing', 'give_tick', 'give_coin'],
            ['Cost', 'get_tick', 'get_coin'],
            ['Dispensed', 'give_tick', 'give_coin'],
            ['Paid', 'get_tick', 'get_coin'],
            ['Give', 'give_tick', 'give_coin'],
            ['Get', 'get_tick', 'get_coin'],
        ]));
    });

    it('pins every old-page column to its XChain schema field', () => {
        expect(configs.map(({ path, endpoint, title }) => [path, endpoint, title]))
            .toEqual(EXPECTED_PAGES);

        for (const config of configs) {
            const expected = EXPECTED_COLUMNS[config.path];
            expect(config.columns.map(definition)).toEqual(expected);
            expect(config.columns.every(({ render: renderCell }) => (
                typeof renderCell === 'function'
            ))).toBe(true);

            const [row] = schemaFixture(config.endpoint).data;
            for (const [, , field] of expected) {
                expect(row).toHaveProperty(field);
            }
        }
    });

    it.each(configs)('renders $path against its endpoint schema', async (config) => {
        const fixture = schemaFixture(config.endpoint);
        for (const key of ['give_coin', 'get_coin']) {
            if (key in fixture.data[0]) fixture.data[0][key] = 'BTC';
        }
        const client = { read: vi.fn().mockResolvedValue(fixture) };

        render(
            <ListPage
                coin="TBTC"
                network="testnet"
                path={config.path}
                client={client}
                pageConfig={config}
            />,
        );

        expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
        const table = await screen.findByRole('table');
        const expectedLabels = EXPECTED_COLUMNS[config.path].map(([label]) => label);
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual([...expectedLabels, 'View']);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        expect(within(table).getAllByRole('link', { name: '1' }).some((link) => (
            link.getAttribute('href') === '/TBTC/block/1'
        ))).toBe(true);
        const addressField = EXPECTED_COLUMNS[config.path]
            .find(([, , , , link]) => link === 'address')[2];
        const address = fixture.data[0][addressField];
        expect(within(table).getAllByTitle(address).length).toBeGreaterThan(0);
        expect(within(table).getAllByRole('link').some((link) => (
            link.getAttribute('href') === `/TBTC/address/${encodeURIComponent(address)}`
        ))).toBe(true);
        const tokenField = EXPECTED_COLUMNS[config.path]
            .find(([, field]) => field === 'give_amount');
        if (tokenField) {
            expect(within(table).getAllByRole('link').some((link) => (
                link.getAttribute('href') === '/TBTC/token/XCHAIN'
            ))).toBe(true);
        }
        const actionField = EXPECTED_COLUMNS[config.path]
            .find(([, field]) => field === 'dispenser_action_index');
        if (actionField) {
            const action = fixture.data[0].dispenser_action_index;
            expect(within(table).getAllByRole('link', { name: action }).some((link) => (
                link.getAttribute('href') === `/TBTC/dispenser/${encodeURIComponent(action)}`
            ))).toBe(true);
        }
        expect(client.read).toHaveBeenCalledWith(
            config.endpoint,
            { COIN: 'TBTC' },
            { query: { limit: 10 } },
        );
    });
});
