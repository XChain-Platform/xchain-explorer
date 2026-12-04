// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ListPage } from '../../../src/templates/ListPage.jsx';
import {
    configs,
    FEE_QUOTE_ENDPOINT,
    FeeQuoteCard,
} from '../../../src/templates/lists/utilityAndBetting.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(cleanup);

describe('utility, betting, and History list configs', () => {
    it('registers every required path with its API endpoint', () => {
        expect(configs.map(({ path, endpoint }) => [path, endpoint])).toEqual([
            ['blocks', 'blocks'],
            ['actions', 'history'],
            ['addresses', 'addresses'],
            ['lists', 'lists'],
            ['links', 'links'],
            ['batches', 'batches'],
            ['sleeps', 'sleeps'],
            ['fees', 'fees'],
            ['controllers', 'controllers'],
            ['bet_feeds', 'betFeeds'],
            ['bets', 'bets'],
            ['history', 'history'],
        ]);
    });

    it('matches the old list column headings', () => {
        expect(Object.fromEntries(configs.map((config) => [
            config.path,
            config.columns.map(({ label }) => label),
        ]))).toEqual({
            blocks: ['Block', 'Time', 'Actions'],
            actions: ['Block', 'Time', 'Action', 'Details'],
            addresses: ['Block', 'Time', 'Source', 'Fee Preference', 'Require Memo'],
            lists: ['Block', 'Time', 'Source', 'List Type', 'Edit Type'],
            links: ['Block', 'Time', 'Source', 'Action 1', 'Action 2', 'Memo'],
            batches: ['Block', 'Time', 'Source'],
            sleeps: ['Block', 'Time', 'Source', 'Type', 'Token', 'Resume Block'],
            fees: ['Block', 'Time', 'Source', 'Token', 'Amount', 'Method', 'Action'],
            controllers: [
                'Block',
                'Time',
                'Scope',
                'Subject',
                'Class',
                'Guard',
                'Event',
                'Cooldown',
                'Drop Block',
            ],
            bet_feeds: ['Block', 'Time', 'Oracle', 'Token', 'Market', 'Status', 'Closes'],
            bets: ['Block', 'Time', 'Bettor', 'Market', 'Outcome', 'Token', 'Stake', 'Status'],
            history: ['Block', 'Time', 'Action', 'Details'],
        });
    });

    for (const config of configs) {
        it(`renders ${config.path} through ListPage with its schema fixture`, async () => {
            const fixture = schemaFixture(config.endpoint);
            const client = { read: vi.fn().mockResolvedValue(fixture) };

            render(
                <ListPage
                    coin="TBTC"
                    network="testnet"
                    path={config.path}
                    pageConfig={config}
                    client={client}
                />,
            );

            expect(screen.getByRole('heading', { name: config.title })).toBeTruthy();
            expect(await screen.findByRole('table')).toBeTruthy();
            expect(client.read).toHaveBeenCalledWith(
                config.endpoint,
                { COIN: 'TBTC' },
                { query: { limit: 10 } },
            );
        });
    }
});

describe('fee quote card', () => {
    it('is attached above the fees table with the feequote endpoint key', () => {
        const fees = configs.find(({ path }) => path === 'fees');
        expect(fees.aboveTable).toBe(FeeQuoteCard);
        expect(fees.feeQuoteEndpoint).toBe(FEE_QUOTE_ENDPOINT);
        expect(FEE_QUOTE_ENDPOINT).toBe('feequote');
    });

    it('submits the old fee quote fields as a read-only query', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({ requiredFeeSats: '2000', valid: true }),
        };
        render(<FeeQuoteCard coin="TBTC" client={client} />);

        fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'ISSUE' } });
        fireEvent.change(screen.getByLabelText('Params (pipe-delimited, optional)'), {
            target: { value: '0|NEWTICK' },
        });
        fireEvent.change(screen.getByLabelText('Source address (optional)'), {
            target: { value: 'tb1qfixture' },
        });
        fireEvent.change(screen.getByLabelText('Fee output (sats, optional)'), {
            target: { value: '2000' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Get Fee Quote' }));

        await waitFor(() => expect(client.read).toHaveBeenCalledWith(
            'feequote',
            { COIN: 'TBTC' },
            {
                query: {
                    action: 'ISSUE',
                    params: '0|NEWTICK',
                    source: 'tb1qfixture',
                    feeOutputSats: '2000',
                },
            },
        ));
        expect(await screen.findByText(/requiredFeeSats/)).toBeTruthy();
        expect(screen.getByText(/"2000"/)).toBeTruthy();
    });
});
