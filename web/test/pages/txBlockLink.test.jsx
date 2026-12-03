// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TransactionPage } from '../../src/pages/tx/TransactionPage.jsx';
import actionRecord from '../fixtures/testnet/TBTC_api_action_566-2c40ed38f9ee.json';
import networkRecord from '../fixtures/testnet/TBTC_api_network-8f71a6037d55.json';
import transactionRecord from '../fixtures/testnet/TBTC_api_transaction_988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb-79adb3292edb.json';

const COIN = 'TBTC';

afterEach(cleanup);

describe('transaction block link', () => {
    it('links the formatted block number to its block page', () => {
        render(
            <TransactionPage
                coin={COIN}
                data={{
                    confirmations: 575,
                    miss: false,
                    network: structuredClone(networkRecord.body),
                    primary: structuredClone(actionRecord.body),
                    tx: structuredClone(transactionRecord.body),
                }}
            />,
        );

        const block = screen.getByRole('link', { name: '163,736' });
        expect(block.getAttribute('href')).toBe('/TBTC/block/163736');
    });
});
