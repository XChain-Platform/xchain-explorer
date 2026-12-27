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
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import partStyles from '../../src/parts/parts.module.css';

const COIN = 'TBTC';
const ACTIONS = [
    {
        action: 'EXECUTE',
        action_index: '7',
        details: { method_name: 'swap' },
        status: 'valid',
    },
    {
        action: 'SEND',
        action_index: '12',
        details: { amount: '2', destination: 'bob', tick: 'XCHAIN' },
        status: 'valid',
    },
];

function transactionData() {
    return {
        confirmations: 3,
        miss: false,
        network: { coin: { symbol: COIN } },
        primary: {
            action_index: '7',
            emissions: [],
            method_name: 'swap',
            status: 'valid',
        },
        tx: {
            actions: ACTIONS,
            block_index: '100',
            source: 'alice',
            timestamp: '1',
            tx_hash: 'transaction-hash',
        },
    };
}

afterEach(cleanup);

describe('transaction action links', () => {
    it('links each index and View button to the action page', () => {
        render(<TransactionPage coin={COIN} data={transactionData()} now={2} />);

        const rows = screen.getAllByRole('row').slice(1);
        expect(rows).toHaveLength(ACTIONS.length);

        rows.forEach((row, position) => {
            const index = ACTIONS[position].action_index;
            const href = `/${COIN}/action/${index}`;

            const viewLink = within(row).getByRole('link', { name: `View action ${index}` });

            expect(within(row).getByRole('link', { name: index }).getAttribute('href')).toBe(href);
            expect(viewLink.getAttribute('href')).toBe(href);
            expect(viewLink.classList).toContain(partStyles.viewButton);
            expect(viewLink.textContent).toBe('View');
            expect(viewLink.querySelector('svg')).toBeNull();
        });
    });

    it('does not build links for an action without an index', () => {
        const data = transactionData();
        data.tx.actions = [{ ...ACTIONS[0], action_index: null }];
        data.primary = { ...data.primary, action_index: null };

        const view = render(<TransactionPage coin={COIN} data={data} now={2} />);

        expect(view.container.querySelector('a[href*="/action/null"]')).toBeNull();
        expect(screen.queryByRole('link', { name: /View action/ })).toBeNull();
    });
});
