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

const now = Math.floor(Date.now() / 1000);
const testDir = dirname(fileURLToPath(import.meta.url));

function initialHome() {
    return {
        network: {
            coin: { price: { usd: 1 } }, fee: { low: 1 },
            network: { block: 1 }, totals: { tokens: 1 },
        },
        blocks: {
            total: 1,
            data: [{ actions: {}, block_index: 1, timestamp: now }],
        },
        history: {
            total: 1,
            data: [{
                action: 'SEND', action_index: 1,
                details: {
                    amount: 1,
                    destination: 'tb1qdestination0000000000000000000000000000000',
                    source: 'tb1qsource000000000000000000000000000000000',
                    tick: 'XCHAIN',
                },
                timestamp: now, tx_hash: 'abc',
            }],
        },
        actionsTotal: 1,
    };
}

function tableClient() {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 1 },
            totals: { tokens: 1 },
        }),
        read: async (resource) => {
            if (resource === 'home') return initialHome();
            if (resource === 'blocks') {
                return { data: [{ actions: {}, block_index: 1, timestamp: now }] };
            }
            if (resource === 'history') {
                return {
                    data: [{
                        action: 'SEND',
                        action_index: 1,
                        details: {
                            amount: 1,
                            destination: 'tb1qdestination0000000000000000000000000000000',
                            tick: 'XCHAIN',
                        },
                        timestamp: now,
                        tx_hash: 'abc',
                    }],
                };
            }
            if (resource === 'actions') {
                return {
                    total: 1,
                    data: [{
                        action_index: 1,
                        source: 'tb1qsource000000000000000000000000000000000',
                    }],
                };
            }
            if (resource === 'token') return { market: {} };
            throw new Error(`Unexpected resource: ${resource}`);
        },
    };
}

afterEach(cleanup);

describe('home latest row sizing', () => {
    it('uses compact grid rows, keeps ages on one line, and gives phone actions two lines', async () => {
        render(<HomePage network="testnet" client={tableClient()} legacyBase="/legacy" />);

        const actions = await screen.findByRole('list', { name: 'Latest Actions' });
        const css = await readFile(join(testDir, '../../src/pages/home/home.module.css'), 'utf8');

        const lists = [
            screen.getByRole('list', { name: 'Latest Blocks' }),
            actions,
        ];
        lists.forEach((list) => {
            within(list).getAllByRole('listitem').forEach((row) => {
                expect(row.classList.contains(styles.latestRow)).toBe(true);
                const [age] = row.getElementsByClassName(styles.age);
                expect(age).toBeTruthy();
                expect(age.classList.contains(styles.nowrap)).toBe(true);
            });
        });
        expect(css).toMatch(/\.actionRow\s*{[^}]*grid-template-areas:[^}]*"badge age view"[^}]*"details details details";/s);
        expect(css).toMatch(/\.blockRow\s*{[^}]*grid-template-columns:[^}]*minmax\(0, 1fr\)/s);
    });
});
