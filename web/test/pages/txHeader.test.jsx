// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import styles from '../../src/pages/tx/tx.module.css';

const COIN = 'TBTC';
const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const css = readFileSync(
    resolve(process.cwd(), 'web/src/pages/tx/tx.module.css'),
    'utf8',
);

function transactionData(networkFee = undefined) {
    return {
        confirmations: 12,
        miss: false,
        network: { coin: { symbol: COIN } },
        primary: {
            action: 'SEND',
            action_index: '7',
            emissions: [],
            fee: { amount: '0.25', tick: 'XCHAIN' },
            gas_limit: '1000',
            gas_used: '21',
            source: 'alice',
            status: 'valid',
        },
        tx: {
            actions: [{
                action: 'SEND',
                action_index: '7',
                details: { amount: '2', destination: 'bob', tick: 'XCHAIN' },
                status: 'valid',
            }],
            block_index: '100',
            network_fee: networkFee,
            source: 'alice',
            timestamp: '1',
            tx_data: 'SEND|2|XCHAIN|bob',
            tx_hash: HASH,
            tx_index: '42',
        },
    };
}

afterEach(cleanup);

describe('transaction header', () => {
    it.each(['MESSAGE', 'SEND'])('renders the primary %s icon in the header', (action) => {
        const data = transactionData();
        data.primary.action = action;
        render(<TransactionPage coin={COIN} data={data} now={2} />);

        const art = screen.getByRole('img', { name: 'Transaction' });
        expect(art.querySelector(`[data-action-icon="${action}"]`)).toBeTruthy();
        expect(art.querySelector('.lucide-circle-dot')).toBeNull();
    });

    it('uses the page font for the title and its tags', () => {
        render(<TransactionPage coin={COIN} data={transactionData()} now={2} />);

        const heading = screen.getByRole('heading', { name: /^Transaction/ });
        const titleRule = css.match(/\.txIdentity\s+h1\s*\{([^}]*)\}/)?.[1] || '';

        expect(heading.closest('header')?.classList.contains(styles.txIdentity)).toBe(true);
        expect(titleRule).toMatch(/font-family:\s*inherit\s*;/);
    });

    it('shows the transaction identity, sheet rows, network fee, and no summary', () => {
        render(<TransactionPage coin={COIN} data={transactionData(1234)} now={2} />);

        expect(screen.getByRole('heading', { name: /^Transaction/ })).toBeTruthy();
        expect(screen.getByText(HASH)).toBeTruthy();
        expect(screen.getByRole('img', { name: 'Transaction' })
            .querySelector('[data-action-icon="SEND"]')).toBeTruthy();
        for (const label of [
            'Status', 'Block', 'Time', 'Source', 'Actions', 'Protocol fee', 'Network fee', 'Gas used',
        ]) {
            expect(screen.getByText(label, { selector: 'dt' })).toBeTruthy();
        }
        expect(screen.queryByText('Transaction hash', { selector: 'dt' })).toBeNull();
        expect(screen.getByText('0.00001234 BTC')).toBeTruthy();
        expect(document.querySelector('p')).toBeNull();
    });

    it.each([
        [1, '0.00000001 BTC'],
        [16, '0.00000016 BTC'],
        [99, '0.00000099 BTC'],
    ])('formats a sub-100-satoshi network fee of %s exactly', (fee, expected) => {
        render(<TransactionPage coin={COIN} data={transactionData(fee)} now={2} />);

        expect(screen.getByText(expected)).toBeTruthy();
    });

    it('omits Network fee when the API value is not numeric', () => {
        render(<TransactionPage coin={COIN} data={transactionData()} now={2} />);

        expect(screen.queryByText('Network fee', { selector: 'dt' })).toBeNull();
    });

    it('defaults to Actions and switches to Technical data', () => {
        render(<TransactionPage coin={COIN} data={transactionData()} now={2} />);

        const actions = screen.getByRole('tab', { name: 'Actions' });
        const technical = screen.getByRole('tab', { name: 'Technical data' });
        expect(actions.getAttribute('aria-selected')).toBe('true');
        expect(technical.getAttribute('aria-selected')).toBe('false');
        expect(actions.querySelector('svg')).toBeTruthy();
        expect(technical.querySelector('svg')).toBeTruthy();
        expect(screen.queryByText('Transaction index')).toBeNull();

        fireEvent.click(technical);

        expect(technical.getAttribute('aria-selected')).toBe('true');
        expect(screen.getByText('Transaction index', { selector: 'dt' })).toBeTruthy();
    });
});
