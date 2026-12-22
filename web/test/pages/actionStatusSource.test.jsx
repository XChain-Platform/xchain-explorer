// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';

const COIN = 'TBTC';
const INDEX = '567';
const SOURCE = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';
const SEND_SOURCE = 'C:BTC:563';

const recordedAction = Object.freeze({
    action: 'SEND',
    action_format: 0,
    action_index: INDEX,
    amount: '5',
    block_index: '163736',
    destination: SOURCE,
    emitted_by: { execution_index: '566', contract_index: '563' },
    source: SOURCE,
    tick: 'DOGE.BRIDGEQA',
    timestamp: '1795834344',
    tx_hash: '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9',
    tx_index: '427',
    sends: [{
        source: SEND_SOURCE,
        destination: SOURCE,
        tick: 'DOGE.BRIDGEQA',
        amount: '5',
    }],
});

function pageData(action = structuredClone(recordedAction)) {
    return {
        miss: false,
        action,
        credits: [],
        debits: [],
        escrows: [],
    };
}

afterEach(cleanup);

describe('action status and send source', () => {
    it('labels a MESSAGE payload coin as the recipient network', () => {
        const action = {
            action: 'MESSAGE',
            action_format: 1,
            action_index: '662',
            block_index: '167228',
            coin: 'DOGE',
            destination: 'nmUN3SanVb323ZECB4fVWtrrWoCmxgmVoL',
            encryption_key: '0371ac8b18ae676b93208bf1c78be2492570db83fa2cdb6618ff2d3115005139a1',
            encryption_method: '2',
            source: 'tb1q0vy8438eeqrc2tx2kk52al8j2rwmcq3nj7jwka',
            status: 'valid',
            timestamp: '1797694332',
            tx_data: 'MESSAGE|1|DOGE|nmUN3SanVb323ZECB4fVWtrrWoCmxgmVoL',
            tx_hash: '4ad643a4f2d7c14dbe7380f13827ac948544c9ac74e1bd6d1f2abcad907d492f',
        };

        render(<ActionPage coin={COIN} index="662" data={pageData(action)} now={1797694400} />);

        const recipientLabel = screen.getByText('Recipient network', { selector: 'dt' });
        expect(within(recipientLabel.parentElement).getByText('DOGE')).toBeTruthy();
        expect(screen.getAllByText('DOGE', { exact: true })).toHaveLength(1);
        expect(screen.queryByText('Coin', { selector: 'dt' })).toBeNull();
        expect(screen.getByRole('link', { name: action.tx_hash }).getAttribute('href'))
            .toBe(`/TBTC/tx/${action.tx_hash}`);
        expect(screen.getAllByRole('link').every((link) => (
            link.getAttribute('href').startsWith('/TBTC/')
        ))).toBe(true);
    });

    it('renders a valid status and the recorded send source for action 567', () => {
        render(<ActionPage coin={COIN} index={INDEX} data={pageData()} now={1795834404} />);

        const statusLabel = screen.getByText('Status', { selector: 'dt' });
        const leftColumn = statusLabel.closest('dl');
        expect([...leftColumn.querySelectorAll('dt')].map((label) => label.textContent)).toEqual([
            'Action', 'Action index', 'Status', 'Block', 'Time',
        ]);
        expect(within(statusLabel.parentElement).getByText('Valid')).toBeTruthy();

        const sendsTable = screen.getByRole('table');
        const sourceLink = within(sendsTable).getByRole('link', { name: SEND_SOURCE });
        expect(sourceLink.getAttribute('href')).toBe('/TBTC/contract/563');
    });

    it('falls back to the action source when a send has no source', () => {
        const action = structuredClone(recordedAction);
        delete action.sends[0].source;

        render(<ActionPage coin={COIN} index={INDEX} data={pageData(action)} now={1795834404} />);

        const sendsTable = screen.getByRole('table');
        const sendsRow = within(sendsTable).getAllByRole('row')[1];
        const sourceCell = within(sendsRow).getAllByRole('cell')[0];
        const sourceLink = within(sourceCell).getByRole('link', { name: SOURCE });
        expect(sourceLink.getAttribute('href')).toBe(`/TBTC/address/${SOURCE}`);
    });
});
