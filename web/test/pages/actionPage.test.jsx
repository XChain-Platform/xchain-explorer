// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';
import { Router } from '../../src/shell/Router.jsx';

const COIN = 'TBTC';
const INDEX = '567';
const SOURCE = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const CONTRACT = 'tb1qcontract3uy9zgamkck5v6zwf7zantafzggsp9nrx';
const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';

const recordedAction = Object.freeze({
    action: 'SEND',
    action_format: 0,
    action_index: INDEX,
    block_index: '163736',
    timestamp: '1795834344',
    tx_hash: HASH,
    tx_index: '427',
    tx_data: 'EXECUTE|0|563|withdraw|DOGE.BRIDGEQA',
    source: SOURCE,
    status: 'valid',
    status_reason: null,
    emitted_by: { execution_index: '566', contract_index: '563' },
    credits: [{ address: SOURCE, tick: 'DOGE.BRIDGEQA', amount: '5' }],
    debits: [{ address: CONTRACT, tick: 'DOGE.BRIDGEQA', amount: '5' }],
    escrows: null,
    sends: [{ source: CONTRACT, destination: SOURCE, tick: 'DOGE.BRIDGEQA', amount: '5' }],
    fee: null,
    runtime: '0ms',
});

function fixtureData() {
    const action = structuredClone(recordedAction);
    return {
        miss: false,
        action,
        credits: action.credits,
        debits: action.debits,
        escrows: [],
    };
}

function renderPage(props = {}) {
    return render(
        <ActionPage
            coin={COIN}
            index={INDEX}
            data={fixtureData()}
            now={1795834404}
            {...props}
        />,
    );
}

beforeEach(() => {
    window.history.replaceState(null, '', '/test-start');
});

afterEach(cleanup);

describe('ActionPage', () => {
    it.each(['MESSAGE', 'SEND'])('renders the own %s icon in the action header', (action) => {
        const data = fixtureData();
        data.action.action = action;
        renderPage({ data });

        const art = screen.getByRole('img', { name: `${action} action` });
        expect(art.querySelector(`[data-action-icon="${action}"]`)).toBeTruthy();
        expect(art.querySelector('.lucide-circle-dot')).toBeNull();
    });

    it('renders the shared header with the action identity and both columns', () => {
        renderPage();

        expect(screen.getByRole('heading', { name: 'SEND 567' })).toBeTruthy();
        expect(screen.getByText('Action', { selector: 'div' })).toBeTruthy();
        expect(screen.getByRole('img', { name: 'SEND action' })
            .querySelector('[data-action-icon="SEND"]')).toBeTruthy();
        for (const label of [
            'Action index', 'Status', 'Block', 'Time',
            'Transaction', 'Source', 'Emitted by',
        ]) {
            expect(screen.getByText(label, { selector: 'dt' })).toBeTruthy();
        }
        expect(screen.getByText('EXECUTE 566 on contract 563')).toBeTruthy();
        expect(screen.getByRole('link', { name: '163,736' }).getAttribute('href'))
            .toBe('/TBTC/block/163736');
        const transaction = screen.getByRole('link', { name: HASH });
        expect(transaction.getAttribute('href')).toBe(`/${COIN}/tx/${HASH}`);
        expect(transaction.textContent).toBe('988a16…b099a9');
        expect(screen.getByText(recordedAction.tx_data).className).toContain('mono');
    });

    it('links a contract source to its contract page', () => {
        const data = fixtureData();
        data.action.source = 'C:BTC:563';
        renderPage({ data });

        expect(screen.getByRole('link', { name: 'C:BTC:563' }).getAttribute('href'))
            .toBe('/TBTC/contract/563');
    });

    it('renders six icon tabs and dims the empty Escrows tab', () => {
        renderPage();

        const tabs = screen.getAllByRole('tab');
        expect(tabs.map((tab) => tab.textContent)).toEqual([
            'Details', 'Credits', 'Debits', 'Escrows', 'Fees', 'Proof',
        ]);
        expect(tabs.every((tab) => tab.querySelector('svg'))).toBe(true);
        expect([...screen.getByRole('tab', { name: 'Escrows' }).querySelectorAll('span')]
            .some((span) => span.className.includes('dimmed'))).toBe(true);
        expect(screen.getByRole('tab', { name: 'Details' }).textContent).not.toMatch(/\d/);
    });

    it('shows a linked token icon in the Details sends table', () => {
        renderPage();

        const token = screen.getByRole('link', { name: 'DOGE.BRIDGEQA' });
        expect(token.getAttribute('href')).toBe('/TBTC/token/DOGE.BRIDGEQA');
        expect(token.querySelector('img')).toBeTruthy();
    });

    it('shows a dash for an empty token in the Details sends table', () => {
        const data = fixtureData();
        data.action.sends[0].tick = '';
        renderPage({ data });

        const sends = screen.getByRole('heading', { name: 'Sends' }).parentElement;
        expect(within(sends).getByText('–')).toBeTruthy();
        expect(within(sends).queryByRole('link', { name: 'DOGE.BRIDGEQA' })).toBeNull();
    });

    it('renders nested action payloads with typed links and fallback values', () => {
        const data = fixtureData();
        Object.assign(data.action, {
            action: 'BATCH',
            sends: [],
            actions: [{
                action_index: '568', action: 'SEND', status: 'valid',
                summary: { tick: 'TOK', amount: '2', destination: SOURCE },
            }],
            emissions: [{ position: 0, emitted_action: 'MINT', action_index: null }],
            mystery: [{ label: 'visible', nested: { value: 3 } }],
        });
        renderPage({ data });

        expect(screen.getByRole('heading', { name: 'Batch actions' })).toBeTruthy();
        const emissions = screen.getByRole('heading', { name: 'Emissions' }).parentElement;
        expect(within(emissions).getByText('MINT')).toBeTruthy();
        expect(within(emissions).getByText('internal')).toBeTruthy();
        expect(within(emissions).getAllByRole('columnheader').map(cell => cell.textContent))
            .toEqual(['#', 'Emitted action', 'Child action']);
        expect(screen.getByRole('heading', { name: 'Mystery' })).toBeTruthy();
        expect(screen.getByRole('link', { name: '568' }).getAttribute('href'))
            .toBe('/TBTC/action/568');
        expect(screen.getByText('{"value":3}')).toBeTruthy();
    });

    it('shows the recorded credit and debit rows with panel counts', () => {
        renderPage();

        fireEvent.click(screen.getByRole('tab', { name: 'Credits' }));
        let panel = screen.getByRole('tabpanel');
        expect(within(panel).getByText('Credits')).toBeTruthy();
        expect(within(panel).getByText('1')).toBeTruthy();
        let token = within(panel).getByRole('link', { name: 'DOGE.BRIDGEQA' });
        expect(token.querySelector('img')).toBeTruthy();
        expect(within(panel).getByText('5')).toBeTruthy();
        expect(within(panel).getByRole('link', { name: SOURCE })).toBeTruthy();

        fireEvent.click(screen.getByRole('tab', { name: 'Debits' }));
        panel = screen.getByRole('tabpanel');
        expect(within(panel).getByText('Debits')).toBeTruthy();
        expect(within(panel).getByRole('link', { name: CONTRACT })).toBeTruthy();
        token = within(panel).getByRole('link', { name: 'DOGE.BRIDGEQA' });
        expect(token.querySelector('img')).toBeTruthy();
        expect(within(panel).getByText('5')).toBeTruthy();
    });

    it('shows the empty escrow and fee states', () => {
        renderPage();

        fireEvent.click(screen.getByRole('tab', { name: 'Escrows' }));
        expect(screen.getByText('No escrows')).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: 'Fees' }));
        expect(screen.getByText('No fee')).toBeTruthy();
    });

    it('requests and renders the cryptographic proof', async () => {
        const client = {
            read: vi.fn().mockResolvedValue({ action_index: INDEX, checkpoint: 'signed-42' }),
        };
        renderPage({ client });

        fireEvent.click(screen.getByRole('tab', { name: 'Proof' }));
        expect(screen.getByText(
            'Cryptographic proof of this action against a signed checkpoint.',
        )).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Request proof' }));

        await waitFor(() => expect(screen.getByText('signed-42')).toBeTruthy());
        expect(client.read).toHaveBeenCalledWith('actionProof', { COIN, INDEX });
    });

    it('explains an uncheckpointed block in plain words instead of a status code', async () => {
        const refusal = Object.assign(new Error('Request failed with status 409'), {
            status: 409,
            body: {
                error: 'The action\'s block is not checkpointed (no signed block_merkle_root to bind to)',
                code: 'ACTION_BLOCK_NOT_CHECKPOINTED',
            },
        });
        const client = { read: vi.fn().mockRejectedValue(refusal) };
        renderPage({ client });

        fireEvent.click(screen.getByRole('tab', { name: 'Proof' }));
        fireEvent.click(screen.getByRole('button', { name: 'Request proof' }));

        await waitFor(() => expect(screen.getByText('Not provable')).toBeTruthy());
        expect(screen.getByText(/block has no signed checkpoint/)).toBeTruthy();
        expect(screen.queryByText('Could not load proof')).toBeNull();
        expect(screen.queryByText(/status 409/)).toBeNull();
        expect(screen.queryByRole('button', { name: 'Request proof' })).toBeNull();
    });

    it('keeps the request button after a transient refusal', async () => {
        const refusal = Object.assign(new Error('Request failed with status 503'), {
            status: 503,
            body: {
                error: 'Hub-mirror has not completed its initial bootstrap; consensus data is unavailable rather than served empty.',
                code: 'MIRROR_NOT_BOOTSTRAPPED',
            },
        });
        const client = { read: vi.fn().mockRejectedValue(refusal) };
        renderPage({ client });

        fireEvent.click(screen.getByRole('tab', { name: 'Proof' }));
        fireEvent.click(screen.getByRole('button', { name: 'Request proof' }));

        await waitFor(() => expect(screen.getByText(/has not completed its initial bootstrap/)).toBeTruthy());
        expect(screen.queryByText(/status 503/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Request proof' })).toBeTruthy();
    });

    it('shows the shared not-found state for a missing index', () => {
        render(<ActionPage coin={COIN} index="missing" data={{ miss: true }} />);

        expect(screen.getByRole('heading', { name: 'Page not found' })).toBeTruthy();
    });

    it('resolves /TBTC/action/567 to the action page', async () => {
        const client = { read: vi.fn().mockResolvedValue(structuredClone(recordedAction)) };
        window.history.replaceState(null, '', '/TBTC/action/567');
        render(
            <Router
                config={{ defaultNetwork: 'testnet', legacyBase: 'https://explorer.xchain.io' }}
                client={client}
            />,
        );

        await waitFor(() => expect(screen.getByRole('heading', { name: 'SEND 567' })).toBeTruthy());
        expect(client.read).toHaveBeenCalledWith('action', { COIN, INDEX });
    });
});
