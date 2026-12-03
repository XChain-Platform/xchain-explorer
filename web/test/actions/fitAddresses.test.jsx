// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../src/actions/details/index.js';
import { ActionPage } from '../../src/pages/action/ActionPage.jsx';
import { TokenHeader } from '../../src/pages/token/TokenHeader.jsx';
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import styles from '../../src/pages/tx/tx.module.css';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import networkRecord from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import tokenRecord from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import transactionRecord from '../fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json';

const COIN = 'TBTC';
const ADDRESS = 'tb1qn0jnafa3uyf8qm3ycxfr2gqv8ud6tgr3ahml8c';
const OWNER = tokenRecord.body.info.owner;
const HASH = transactionRecord.body.tx_hash;

function cut(value) {
    return `${value.slice(0, 6)}…${value.slice(-6)}`;
}

function expectLinkedAddressText(view, value) {
    const link = view.getByRole('link', { name: value });

    expect(link.textContent).toBe(cut(value));
    expect(link.getAttribute('title')).toBe(value);
    return link;
}

function expectBlockAddressLink(view, value) {
    const href = `/${COIN}/address/${encodeURIComponent(value)}`;
    const links = view.getAllByRole('link', { name: value });
    const link = links.find((candidate) => candidate.getAttribute('href') === href
        && candidate.style.display === 'block');

    expect(link).toBeTruthy();
}

afterEach(cleanup);

describe('fitted explorer addresses and transaction hashes', () => {
    it('renders a fitted SEND destination with a full accessible name', () => {
        const segments = actionDetails('SEND', {
            amount: '5',
            destination: ADDRESS,
            source: 'sender',
            tick: 'XCHAIN',
        }, COIN);
        const view = render(<ActionDetails coin={COIN} segments={segments} />);

        const link = expectLinkedAddressText(view, ADDRESS);
        expect(link.getAttribute('aria-label')).toBe(ADDRESS);
    });

    it('renders the 34-character token owner with AddressText in a block room', () => {
        const token = structuredClone(tokenRecord.body);
        token.info.owner = OWNER;
        const view = render(<TokenHeader token={token} network={{}} />);
        const addressText = view.getByLabelText(OWNER);

        expect(OWNER).toHaveLength(34);
        expect(addressText.textContent).toBe(cut(OWNER));
        expect(addressText.parentElement.style.display).toBe('block');
    });

    it('renders the action fixture transaction hash with a full-value link', () => {
        const action = structuredClone(actionRecord.body);
        const view = render(
            <ActionPage
                coin={COIN}
                index={action.action_index}
                data={{ miss: false, action }}
                now={Number(action.timestamp) + 1}
            />,
        );

        expectLinkedAddressText(view, action.tx_hash);
        expectBlockAddressLink(view, action.source);
    });

    it('renders the transaction fixture hash in full in the header', () => {
        const tx = structuredClone(transactionRecord.body);
        const primary = structuredClone(actionRecord.body);
        const network = structuredClone(networkRecord.body);
        const view = render(
            <TransactionPage
                coin={COIN}
                data={{ confirmations: 575, miss: false, network, primary, tx }}
                now={Number(network.network.time)}
            />,
        );

        const hash = view.getByText(HASH, { selector: `.${styles.hash}` });

        expect(hash.textContent).toBe(HASH);
        expectBlockAddressLink(view, primary.source);
    });

    it('leaves no fixed fitting opt-outs or short calls in the scoped source files', async () => {
        const paths = [
            'web/src/actions/ActionDetails.jsx',
            'web/src/pages/action/ActionPage.jsx',
            'web/src/pages/token/TokenHeader.jsx',
            'web/src/pages/tx/TransactionPage.jsx',
        ];
        const sources = await Promise.all(paths.map((path) => (
            readFile(resolve(process.cwd(), path), 'utf8')
        )));

        for (const source of sources) {
            expect(source).not.toContain('fit={false}');
            expect(source).not.toContain('short(');
        }
    });
});
