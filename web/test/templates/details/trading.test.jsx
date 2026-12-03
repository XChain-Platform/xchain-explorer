// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { configs } from '../../../src/templates/details/trading.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

const cases = Object.freeze({
    market: Object.freeze({
        query: 'XCHAIN/BTC',
        header: {
            tick1: 'XCHAIN',
            tick2: 'BTC',
            tick1_price: '12.5',
            tick1_24hr_high: '13',
            tick1_24hr_low: '11',
            tick1_24hr_price: '12',
            tick1_24hr_change: '0.5',
            tick1_24hr_volume: '250',
        },
        row: {
            action_index: '31',
            block_index: '200',
            timestamp: '1767225600',
            type: 'buy',
            price: '0.1',
            give_amount: '10',
            get_amount: '1',
        },
        heading: 'XCHAIN / BTC Market',
        headerValue: '12.5',
        rowValue: 'buy',
    }),
    dispenser: Object.freeze({
        query: '42',
        header: {
            action: 'DISPENSER',
            action_index: '42',
            source: 'tb1qowner',
            get_address: 'tb1qpayto',
            give_tick: 'XCHAIN',
            give_amount: '25',
            get_coin: 'BTC',
            get_amount: '0.01',
            status: 'valid',
            state: { status: 'open', give_remaining: '75' },
        },
        row: {
            action_index: '43',
            block_index: '201',
            timestamp: '1767225600',
            destination: 'tb1qbuyer',
            give_amount: '25',
            get_amount: '0.01',
        },
        heading: 'Dispenser #42',
        headerValue: '25 XCHAIN',
        rowTitle: 'tb1qbuyer',
    }),
    oracle: Object.freeze({
        query: 'tb1qoracle',
        header: {
            address: 'tb1qoracle',
            total_feeds: 8,
            active_feeds: 2,
            counts: { resolved: 5, cancelled: 1 },
            fees_earned: [{ amount: '3', tick: 'XCHAIN' }],
            price: {
                total_publishes: 4,
                pairs: [{ coin: 'BTC', tick: 'XCHAIN', fiat: 'USD' }],
            },
        },
        row: {
            id: '7',
            block_time: '1767225600',
            source_chain: 'BTC',
            source_address: 'tb1qoracle',
            tick: 'XCHAIN',
            fiat: 'USD',
            value: '12.5',
        },
        heading: 'Oracle tb1qoracle',
        headerValue: 'BTC/XCHAIN/USD',
        rowTitle: 'tb1qoracle',
    }),
    rich_list: Object.freeze({
        query: 'XCHAIN',
        header: {
            tick: 'XCHAIN',
            supply: '1000000',
            max_supply: '2000000',
            holder_count: 250,
            ranked_count: 100,
            top_holder_percent: '12.5',
            top_ten_percent: '40',
        },
        row: {
            address: 'tb1qholder',
            amount: '125000',
            percent: '12.5%',
        },
        heading: 'XCHAIN Rich List',
        headerValue: '1,000,000',
        rowTitle: 'tb1qholder',
    }),
});

describe('trading detail configs', () => {
    it('declares every assigned detail type and parses the market pair', () => {
        expect(configs.map(({ type, endpoint }) => ({ type, endpoint }))).toEqual([
            { type: 'market', endpoint: 'market' },
            { type: 'dispenser', endpoint: 'dispenser' },
            { type: 'oracle', endpoint: 'oracle' },
            { type: 'rich_list', endpoint: 'richList' },
        ]);
        expect(configs[0].params('XCHAIN/BTC')).toEqual({ TICK1: 'XCHAIN', TICK2: 'BTC' });
        expect(configs[1].endpoint).toBe('dispenser');
    });

    it.each(configs)('renders $type header and first tab against its schemas', async (pageConfig) => {
        const fixture = cases[pageConfig.type];
        const tab = pageConfig.tabs[0];
        const header = schemaFixture(pageConfig.endpoint, fixture.header);
        const rows = schemaFixture(tab.endpoint, { total: 1, data: [fixture.row] });
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? header : rows
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                type={pageConfig.type}
                query={fixture.query}
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: fixture.heading })).toBeTruthy();
        expect(screen.getByText(fixture.headerValue)).toBeTruthy();
        const table = await screen.findByRole('table');
        if (fixture.rowTitle) {
            expect(within(table).getAllByTitle(fixture.rowTitle)).toHaveLength(2);
        } else {
            expect(within(table).getByText(fixture.rowValue)).toBeTruthy();
        }
        expect(within(table).getAllByRole('row')).toHaveLength(2);
    });
});
