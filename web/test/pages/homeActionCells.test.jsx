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

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import styles from '../../src/pages/home/home.module.css';

const source = 'tb1qsource000000000000000000000000000000000';
const destination = 'tb1qdestination0000000000000000000000000000000';
const testDir = dirname(fileURLToPath(import.meta.url));

function actionClient() {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 1 },
            totals: { tokens: 1 },
        }),
        read: async (resource) => {
            if (resource === 'blocks') return { data: [] };
            if (resource === 'actions') return { total: 1 };
            if (resource === 'sends') {
                return {
                    data: [{
                        action: 'SEND',
                        action_index: 1,
                        amount: 5,
                        destination,
                        source,
                        tick: 'LONGTOKENNAME',
                        timestamp: 1,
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

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('home action cells', () => {
    it('keeps address ends visible and the amount on one line', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} legacyBase="/legacy" />);

        const table = await screen.findByRole('table', { name: 'Latest Actions' });
        const row = within(table).getAllByRole('row')[1];
        const cells = within(row).getAllByRole('cell');
        const addresses = within(cells[3]).getAllByRole('link');
        const css = await readFile(join(testDir, '../../src/pages/home/home.module.css'), 'utf8');

        addresses.forEach((link) => {
            expect(link.textContent.replace('…', '').length).toBeGreaterThanOrEqual(8);
            expect(link.classList.contains(styles.addressLink)).toBe(true);
        });
        expect(css).toMatch(/\.addressLink\s*{[^}]*min-width:\s*9ch;/s);
        expect(cells[2].firstElementChild.classList.contains(styles.nowrap)).toBe(true);
        expect(within(cells[2]).getByRole('link').title).toBe('LONGTOKENNAME');
    });
});
