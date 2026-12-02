/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import styles from '../../src/pages/home/home.module.css';

const now = Math.floor(Date.now() / 1000);

function tableClient() {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 1 },
            totals: { tokens: 1 },
        }),
        read: async (resource) => {
            if (resource === 'blocks') {
                return { data: [{ block_index: 1, timestamp: now }] };
            }
            if (resource === 'actions') return { total: 1 };
            if (resource === 'sends') {
                return {
                    data: [{
                        action: 'SEND',
                        action_index: 1,
                        amount: 1,
                        destination: 'tb1qdestination0000000000000000000000000000000',
                        source: 'tb1qsource000000000000000000000000000000000',
                        tick: 'XCHAIN',
                        timestamp: now,
                        tx_hash: 'abc',
                    }],
                };
            }
            if (resource === 'mints' || resource === 'issues') return { data: [] };
            if (resource === 'token') return { market: {} };
            throw new Error(`Unexpected resource: ${resource}`);
        },
    };
}

afterEach(cleanup);

describe('home table sizing', () => {
    it('uses fixed table layout and keeps every Age cell on one line', async () => {
        render(<HomePage network="testnet" client={tableClient()} legacyBase="/legacy" />);

        const actions = await screen.findByRole('table', { name: 'Latest Actions' });
        expect(actions.classList.contains(styles.fixedLayout)).toBe(true);

        const tables = [
            screen.getByRole('table', { name: 'Latest Blocks' }),
            actions,
        ];
        tables.forEach((table) => {
            const rows = within(table).getAllByRole('row');
            rows.slice(1).forEach((row) => {
                const ageCell = row.querySelector(':scope > :last-child');
                expect(ageCell.firstElementChild.classList.contains(styles.nowrap)).toBe(true);
            });
        });
    });
});
