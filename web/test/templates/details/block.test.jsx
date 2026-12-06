// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { configs } from '../../../src/templates/details/block.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

afterEach(cleanup);

describe('block detail config', () => {
    it('declares the block endpoint, route parameters, and Actions tab', () => {
        expect(configs.map(({ type, endpoint }) => ({ type, endpoint }))).toEqual([
            { type: 'block', endpoint: 'block' },
        ]);
        expect(configs[0].params('163736')).toEqual({ QUERY: '163736' });
        expect(configs[0].tabs.map(({ key, endpoint }) => ({ key, endpoint }))).toEqual([
            { key: 'actions', endpoint: 'blockHistory' },
        ]);
    });

    it.each(configs)('renders $type against its endpoint schemas', async (pageConfig) => {
        const actionsHash = '7c44752faba6f3c1dcdb821b15f5c3824b2ed736fcf16f3bd3e2a5b0b74737fe';
        const destination = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
        const block = schemaFixture(pageConfig.endpoint, {
            block_index: '163736',
            actions_hash: actionsHash,
            contract_hash: 'contract-hash',
            ledger_hash: 'ledger-hash',
            state_hash: 'state-hash',
        });
        const history = schemaFixture(pageConfig.tabs[0].endpoint, {
            data: [{
                action: 'SEND',
                action_index: '567',
                block_index: '163736',
                timestamp: '1795834344',
                details: { tick: 'XCHAIN', amount: '5', destination },
            }],
            total: 1,
        });
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? block : history
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                network="testnet"
                type={pageConfig.type}
                query="163736"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'Block 163,736' })).toBeTruthy();
        expect(screen.getByTitle(actionsHash).getAttribute('title')).toBe(actionsHash);
        expect(screen.getByText('contract-hash')).toBeTruthy();
        expect(screen.getByText('ledger-hash')).toBeTruthy();
        expect(screen.getByText('state-hash')).toBeTruthy();
        const table = await screen.findByRole('table');
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(['#', 'Block', 'Time', 'Action', 'Details', 'View']);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
        const details = within(table).getByTitle(`5 XCHAIN to ${destination}`);
        const tokenLink = within(details).getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(tokenLink.previousSibling.textContent).toBe('5 ');
        expect(within(details).getByRole('link', { name: destination }).getAttribute('href'))
            .toBe(`/TBTC/address/${destination}`);
        expect(client.read).toHaveBeenCalledWith(
            'block',
            { COIN: 'TBTC', QUERY: '163736' },
        );
        expect(client.read).toHaveBeenCalledWith(
            'blockHistory',
            { COIN: 'TBTC', QUERY: '163736' },
            { query: { limit: 10 } },
        );
    });
});
