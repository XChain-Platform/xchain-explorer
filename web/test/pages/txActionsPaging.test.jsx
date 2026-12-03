// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';

const COIN = 'TBTC';

function transactionData(count) {
    const actions = Array.from({ length: count }, (_, position) => ({
        action: 'SEND',
        action_index: String(position + 1),
        details: {
            amount: String(position + 1),
            destination: `destination-${position + 1}`,
            tick: 'XCHAIN',
        },
        status: 'valid',
    }));
    return {
        confirmations: 3,
        miss: false,
        network: { coin: { symbol: COIN } },
        primary: {
            ...actions[0],
            emissions: [],
            source: 'alice',
        },
        tx: {
            actions,
            block_index: '100',
            source: 'alice',
            timestamp: '1',
            tx_hash: 'transaction-hash',
        },
    };
}

function actionsTable() {
    return screen.getByRole('heading', { name: 'Actions' }).parentElement.querySelector('table');
}

function actionRows() {
    return within(actionsTable()).getAllByRole('row').slice(1);
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('transaction Actions paging', () => {
    it('pages a large client-side action list using the rows preference', () => {
        localStorage.setItem('xchain-explorer.pref.rows', '25');
        render(<TransactionPage coin={COIN} data={transactionData(60)} now={2} />);

        expect(screen.getAllByRole('navigation', { name: 'List pages' })).toHaveLength(2);
        expect(screen.getAllByText('Page 1 of 3')).toHaveLength(2);
        expect(screen.getAllByText('60 results')).toHaveLength(2);
        expect(actionRows()).toHaveLength(25);
        expect(within(actionRows()[0]).getByRole('link', { name: '1' })).toBeTruthy();

        fireEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);
        expect(actionRows()).toHaveLength(25);
        expect(within(actionRows()[0]).getByRole('link', { name: '26' })).toBeTruthy();

        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        expect(actionRows()).toHaveLength(10);
        expect(within(actionRows()[0]).getByRole('link', { name: '51' })).toBeTruthy();
    });

    it('renders one-page bars and leaves the Detail column unconstrained', () => {
        localStorage.setItem('xchain-explorer.pref.rows', '25');
        render(<TransactionPage coin={COIN} data={transactionData(2)} now={2} />);

        expect(screen.getAllByRole('navigation', { name: 'List pages' })).toHaveLength(2);
        expect(screen.getAllByText('Page 1 of 1')).toHaveLength(2);
        expect(screen.getAllByText('2 results')).toHaveLength(2);
        expect(actionRows()).toHaveLength(2);

        const widths = [...actionsTable().querySelectorAll('col')]
            .map((column) => column.style.width);
        expect(widths).toEqual(['6rem', '13rem', '', '7rem', '7rem']);
        expect(screen.getByRole('columnheader', { name: 'Detail' }).className).not.toBe('');
    });
});
