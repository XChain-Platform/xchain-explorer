// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { configs } from '../../../src/templates/details/activity.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

const cases = {
    bet_feed: {
        detail: {
            action_index: '73',
            block_index: '400',
            label: 'Will the launch succeed?',
            source: 'tb1qoracle',
            tick: 'XCHAIN',
            fee: '2.5',
            deadline: '1770000000',
            expire_at: '1771000000',
            min_amount: '5.00000000',
            feed_status: 'open',
        },
        heading: 'Betting Market 73',
        headerValue: 'Will the launch succeed?',
        tabEndpoint: 'feedBets',
        tabRow: {
            action_index: '81',
            block_index: '405',
            timestamp: '1770000100',
            source: 'tb1qbettor',
            feed_action_index: '73',
            outcome: '1',
            tick: 'XCHAIN',
            amount: '12.5',
            bet_status: 'open',
        },
        rowValue: 'tb1qbettor',
        headers: ['#', 'Block', 'Time', 'Bettor', 'Market', 'Outcome', 'Token', 'Stake', 'Status', 'View'],
    },
    poll: {
        detail: {
            action_index: '91',
            block_index: '500',
            question: 'Adopt proposal A?',
            tick: 'XCHAIN',
            source: 'tb1qcreator',
            end_block: '750',
            tally_mode: 'plurality',
            weight_mode: 'balance',
            max_selections: '1',
            poll_status: 'open',
        },
        heading: 'Poll 91',
        headerValue: 'Adopt proposal A?',
        tabEndpoint: 'pollVotes',
        tabRow: {
            action_index: '93',
            block_index: '505',
            timestamp: '1770000200',
            source: 'tb1qvoter',
            poll_index: '91',
            choice: '0',
            share: '25',
        },
        rowValue: 'tb1qvoter',
        headers: ['#', 'Block', 'Time', 'Voter', 'Poll', 'Choice', 'Share', 'View'],
    },
    xcall: {
        detail: {
            call_id: 'call-123',
            block_index: '600',
            timestamp: '1770000300',
            tx_hash: 'abc123',
            target_chain: 'TDOGE',
            method: 'settle',
            request_status: 'completed',
        },
        heading: 'Cross-Chain Call call-123',
        headerValue: 'To TDOGE',
        tabEndpoint: 'xcalls',
        tabRow: {
            action_index: '111',
            block_index: '601',
            timestamp: '1770000310',
            contract_index: '12',
            target_chain: 'TDOGE',
            target_contract_index: '24',
            method: 'settle',
            request_status: 'completed',
        },
        rowValue: 'settle',
        headers: [
            '#',
            'Block',
            'Time',
            'Source Contract',
            'Target Chain',
            'Target Contract',
            'Method',
            'Status',
            'View',
        ],
    },
    execution: {
        detail: {
            action_index: '121',
            contract: '563',
            contract_index: '12',
            caller: 'tb1qcaller',
            method_name: 'transfer',
            input_params: '["tb1qrecipient","5"]',
            gas_used: '450',
            gas_limit: '1000',
            emitted_count: 2,
            status: 'valid',
            error_message: null,
        },
        heading: 'Execution 121',
        headerValue: '450 / 1,000',
        tabEndpoint: 'contractExecutions',
        tabRow: {
            action_index: '121',
            block_index: '610',
            timestamp: '1770000400',
            contract_index: '12',
            caller: 'tb1qcaller',
            method_name: 'transfer',
            gas_used: '450',
        },
        rowValue: 'tb1qcaller',
        headers: [
            '#',
            'Block',
            'Time',
            'Contract',
            'Caller',
            'Method',
            'Gas Used',
            'View',
        ],
    },
};

describe('activity detail configs', () => {
    it('declares the activity endpoints, route parameters, and related tabs', () => {
        expect(configs.map(({ type, endpoint, tabs }) => ({
            type,
            endpoint,
            tabs: tabs.map(({ key, endpoint: tabEndpoint }) => ({ key, endpoint: tabEndpoint })),
        }))).toEqual([
            { type: 'bet_feed', endpoint: 'betFeed', tabs: [{ key: 'bets', endpoint: 'feedBets' }] },
            { type: 'poll', endpoint: 'poll', tabs: [{ key: 'ballots', endpoint: 'pollVotes' }] },
            { type: 'xcall', endpoint: 'xcall', tabs: [] },
            {
                type: 'execution',
                endpoint: 'execution',
                tabs: [{ key: 'executions', endpoint: 'contractExecutions' }],
            },
        ]);
        expect(configs.map((config) => config.params('73')))
            .toEqual(configs.map(() => ({ QUERY: '73' })));
    });

    it.each(configs.filter(({ tabs }) => tabs.length > 0))(
        'renders $type against its endpoint schemas',
        async (pageConfig) => {
            const testCase = cases[pageConfig.type];
            const detailRow = schemaFixture(pageConfig.endpoint, testCase.detail);
            const detail = pageConfig.type === 'execution' ? { data: [detailRow] } : detailRow;
            const tab = pageConfig.tabs[0];
            const tabResponse = schemaFixture(tab.endpoint, {
                total: 1,
                data: [testCase.tabRow],
            });
            const client = {
                read: vi.fn((endpoint) => Promise.resolve(
                    endpoint === pageConfig.endpoint ? detail : tabResponse
                )),
            };

            render(
                <DetailPage
                    coin="TBTC"
                    network="testnet"
                    type={pageConfig.type}
                    query="73"
                    client={client}
                    pageConfig={pageConfig}
                />,
            );

            expect(await screen.findByRole('heading', { name: testCase.heading })).toBeTruthy();
            expect(screen.getByText(testCase.headerValue)).toBeTruthy();
            expect(client.read).toHaveBeenCalledWith(
                pageConfig.endpoint,
                { COIN: 'TBTC', QUERY: '73' },
            );

            const table = await screen.findByRole('table');
            expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
                .toEqual(testCase.headers);
            expect(within(table).getByText(testCase.rowValue)).toBeTruthy();
            expect(within(table).getAllByRole('row')).toHaveLength(2);
            expect(client.read).toHaveBeenCalledWith(
                tab.endpoint,
                pageConfig.type === 'execution'
                    ? { COIN: 'TBTC', QUERY: '563' }
                    : { COIN: 'TBTC', QUERY: '73' },
                { query: { limit: 10 } },
            );
        },
    );

    it('renders the xcall header without reading an unfiltered tab', async () => {
        const pageConfig = configs.find(({ type }) => type === 'xcall');
        const client = {
            read: vi.fn().mockResolvedValue(schemaFixture('xcall', cases.xcall.detail)),
        };

        render(
            <DetailPage
                coin="TBTC"
                type="xcall"
                query="call-123"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: cases.xcall.heading })).toBeTruthy();
        expect(screen.queryByRole('tablist')).toBeNull();
        expect(client.read).toHaveBeenCalledTimes(1);
    });

    it('renders an execution header from the first response row', async () => {
        const pageConfig = configs.find((config) => config.type === 'execution');
        const execution = {
            action_index: '566',
            contract: '12',
            contract_index: '12',
            caller: 'tb1qexecutioncaller',
            method_name: 'mint',
            input_params: '[]',
            gas_used: '450',
            gas_limit: '1000',
            emitted_count: 1,
            status: 'valid',
            error_message: null,
        };
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === 'execution'
                    ? { data: [execution] }
                    : schemaFixture('contractExecutions', { total: 0, data: [] })
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                network="testnet"
                type="execution"
                query="566"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'Execution 566' })).toBeTruthy();
        expect(screen.getByText('mint')).toBeTruthy();
        expect(screen.getByText('tb1qexecutioncaller')).toBeTruthy();
        expect(screen.getByText('12')).toBeTruthy();
        expect(screen.getByText('450 / 1,000')).toBeTruthy();
    });
});
