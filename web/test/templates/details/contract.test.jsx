// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiClient } from '../../../src/api/client.js';
import partStyles from '../../../src/parts/parts.module.css';
import { DetailPage } from '../../../src/templates/DetailPage.jsx';
import { configs } from '../../../src/templates/details/contract.js';
import { schemaFixture } from '../../helpers/schemaFixture.js';

const timestamp = '1767225600';

const tabRows = Object.freeze({
    contractExecutions: {
        action_index: '43',
        block_index: '100',
        timestamp,
        contract_index: '42',
        caller: 'tb1qcaller',
        method_name: 'balanceOf',
        gas_used: '21000',
    },
    contractStakesOf: {
        action_index: '44',
        block_index: '101',
        timestamp,
        source: 'tb1qstaker',
        signing_pubkey: '02abcdef',
        target_contract_index: '42',
        tick: 'XCHAIN',
        amount: '25.5',
    },
    contractEmissions: {
        id: '45',
        block_index: '102',
        timestamp,
        execution_index: '43',
        contract_index: '42',
        position: '1',
        emitted_action: 'SEND',
        action_index: '46',
        status: 'valid',
    },
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('contract detail config', () => {
    it('declares the contract endpoint and filtered detail tabs', () => {
        expect(configs.map(({ type, endpoint }) => ({ type, endpoint }))).toEqual([
            { type: 'contract', endpoint: 'contract' },
        ]);
        expect(configs[0].params('42')).toEqual({ QUERY: '42' });
        expect(configs[0].tabs.map(({ key, endpoint, columns }) => ({
            key,
            endpoint,
            labels: columns.map(({ label }) => label),
        }))).toEqual([
            {
                key: 'executions',
                endpoint: 'contractExecutions',
                labels: ['#', 'Block', 'Time', 'Contract', 'Caller', 'Method', 'Gas Used'],
            },
            {
                key: 'stakes',
                endpoint: 'contractStakesOf',
                labels: ['#', 'Block', 'Time', 'Source', 'Signing Pubkey', 'Contract', 'Token', 'Amount'],
            },
            {
                key: 'emissions',
                endpoint: 'contractEmissions',
                labels: ['#', 'Block', 'Time', 'Execution', 'Contract', 'Position', 'Emitted Action', 'Child Action', 'Status'],
            },
        ]);
    });

    it.each(configs)('renders $type against its endpoint schema and every tab row', async (pageConfig) => {
        window.history.replaceState({}, '', '/TBTC/contract/42');
        const contract = schemaFixture(pageConfig.endpoint, {
            action_index: '42',
            meta_name: 'Escrow',
            meta_version: 'v1.0',
            meta_description: 'Holds funds until release.',
            source: 'tb1qdeployer',
            code_hash: '0123456789abcdef',
            methods: ['balanceOf'],
            constructor_params: 'XCHAIN|25',
            api_version: 1,
            status: 'valid',
            owner_withdraw: false,
            cooldown_blocks: 12,
            slash_destination: null,
            permissions: ['SEND'],
            permissions_error: false,
            max_take_bps: 250,
            vm_query_enabled: true,
        });
        const responses = Object.fromEntries(pageConfig.tabs.map(({ endpoint }) => [
            endpoint,
            { total: 1, data: [tabRows[endpoint]] },
        ]));
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? contract : responses[endpoint]
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                type={pageConfig.type}
                query="42"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        expect(await screen.findByRole('heading', { name: 'Escrow v1.0' })).toBeTruthy();
        expect(screen.getByText('Holds funds until release.')).toBeTruthy();
        expect(screen.getByText('tb1qdeployer')).toBeTruthy();
        expect(screen.getAllByText('balanceOf').length).toBeGreaterThan(0);
        expect(screen.getByText('Read Contract')).toBeTruthy();
        expect(screen.getByText('Contract State Proof')).toBeTruthy();

        let table = await screen.findByRole('table');
        expect(within(table).getByText('21,000')).toBeTruthy();
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(['#', 'Block', 'Time', 'Contract', 'Caller', 'Method', 'Gas Used', 'View']);

        fireEvent.click(screen.getByRole('tab', { name: 'Stakes' }));
        table = await screen.findByRole('table');
        expect(within(table).getByText('25.5')).toBeTruthy();
        expect(within(table).getByRole('link', { name: 'XCHAIN' }).getAttribute('href'))
            .toBe('/TBTC/token/XCHAIN');

        fireEvent.click(screen.getByRole('tab', { name: 'Emissions' }));
        table = await screen.findByRole('table');
        expect(within(table).getByText('SEND')).toBeTruthy();
        expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent))
            .toEqual(['#', 'Block', 'Time', 'Execution', 'Contract', 'Position', 'Emitted Action', 'Child Action', 'Status', 'View']);

        expect(client.read).toHaveBeenCalledWith('contract', { COIN: 'TBTC', QUERY: '42' });
        for (const { endpoint } of pageConfig.tabs) {
            expect(client.read).toHaveBeenCalledWith(
                endpoint,
                { COIN: 'TBTC', QUERY: '42', TYPE: 'contract' },
                { query: { limit: 10 } },
            );
        }
    });

    it('renders the contract 563 header values', async () => {
        const pageConfig = configs[0];
        const deployer = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
        const codeHash = '0123456789abcdef'.repeat(4);
        const contract = schemaFixture(pageConfig.endpoint, {
            action_index: '563',
            source: deployer,
            code_hash: codeHash,
            status: 'valid',
        });
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? contract : { total: 0, data: [] }
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                type="contract"
                query="563"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const status = await screen.findByText('Valid');
        expect(status.classList).toContain(partStyles.success);
        const deployerLink = screen.getByRole('link', { name: deployer });
        expect(deployerLink.getAttribute('href')).toBe(`/TBTC/address/${deployer}`);
        expect(deployerLink.getAttribute('title')).toBe(deployer);
        const codeHashValue = screen.getByTitle(codeHash);
        expect(codeHashValue.textContent).toContain('…');
    });

    it('renders an invalid contract status without the success tone', async () => {
        const pageConfig = configs[0];
        const contract = schemaFixture(pageConfig.endpoint, {
            action_index: '563',
            status: 'invalid: x',
        });
        const client = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === pageConfig.endpoint ? contract : { total: 0, data: [] }
            )),
        };

        render(
            <DetailPage
                coin="TBTC"
                type="contract"
                query="563"
                client={client}
                pageConfig={pageConfig}
            />,
        );

        const status = await screen.findByText('Invalid: x');
        expect(status.classList).not.toContain(partStyles.success);
    });

    it('keeps the read simulator and contract state proof requests', async () => {
        window.history.replaceState({}, '', '/TBTC/contract/42');
        const pageConfig = configs[0];
        const contract = schemaFixture(pageConfig.endpoint, {
            action_index: '42',
            meta_name: 'Escrow',
            meta_version: null,
            methods: ['balanceOf'],
            vm_query_enabled: true,
        });
        const pageClient = {
            read: vi.fn((endpoint) => Promise.resolve(
                endpoint === 'contract' ? contract : { total: 0, data: [] }
            )),
        };
        const request = vi.spyOn(apiClient, 'read').mockResolvedValue({ success: true });

        render(
            <DetailPage
                coin="TBTC"
                type="contract"
                query="42"
                client={pageClient}
                pageConfig={pageConfig}
            />,
        );

        await screen.findByRole('heading', { name: 'Escrow' });
        fireEvent.change(screen.getByLabelText('Parameters'), { target: { value: 'alice|25' } });
        fireEvent.change(screen.getByLabelText('Caller'), { target: { value: 'tb1qcaller' } });
        fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));
        await waitFor(() => expect(request).toHaveBeenCalledWith(
            'contractCall',
            { COIN: 'TBTC', CONTRACT_INDEX: '42' },
            {
                method: 'POST',
                body: {
                    method: 'balanceOf',
                    params: ['alice', '25'],
                    caller: 'tb1qcaller',
                },
            },
        ));

        fireEvent.change(screen.getByLabelText('State key'), { target: { value: 'balance:alice' } });
        fireEvent.click(screen.getByRole('button', { name: 'Request Proof' }));
        await waitFor(() => expect(request).toHaveBeenCalledWith(
            'contractStateProof',
            {
                COIN: 'TBTC',
                CONTRACT_INDEX: '42',
                KEY: 'balance:alice',
            },
        ));
    });
});
