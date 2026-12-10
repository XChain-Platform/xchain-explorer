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

function initialHome() {
    return {
        network: {
            coin: { price: { usd: 1 } }, fee: { low: 1 },
            network: { block: 1 }, totals: { tokens: 1 },
        },
        blocks: { data: [], total: 0 },
        history: {
            total: 1,
            data: [{
                action: 'SEND', action_index: 1,
                details: { amount: 5, destination, source, tick: 'LONGTOKENNAME' },
                timestamp: 1, tx_hash: 'abc',
            }],
        },
        actionsTotal: 1,
    };
}

function actionClient() {
    return {
        readNetwork: async () => ({
            coin: { price: { usd: 1 } },
            fee: { low: 1 },
            network: { block: 1 },
            totals: { tokens: 1 },
        }),
        read: async (resource) => {
            if (resource === 'home') return initialHome();
            if (resource === 'blocks') return { data: [] };
            if (resource === 'history') {
                return {
                    data: [{
                        action: 'SEND',
                        action_index: 1,
                        details: {
                            amount: 5,
                            destination,
                            tick: 'LONGTOKENNAME',
                        },
                        timestamp: 1,
                        tx_hash: 'abc',
                    }],
                };
            }
            if (resource === 'actions') {
                return { total: 1, data: [{ action_index: 1, source }] };
            }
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
    it('renders the semantic details on one ellipsized line with the full text in title', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} legacyBase="/legacy" />);

        const list = await screen.findByRole('list', { name: 'Latest Actions' });
        const row = within(list).getByRole('listitem');
        const detail = row.querySelector('[title]');
        const css = await readFile(join(testDir, '../../src/pages/home/home.module.css'), 'utf8');

        expect(detail.title).toBe(`${source} sent 5 LONGTOKENNAME to ${destination}`);
        expect(within(detail).getAllByRole('link').map((link) => link.getAttribute('href')))
            .toEqual([
                `/TBTC/address/${source}`,
                '/TBTC/token/LONGTOKENNAME',
                `/TBTC/address/${destination}`,
            ]);
        expect(detail.parentElement.classList.contains(styles.actionDetails)).toBe(true);
        expect(css).toMatch(/\.actionDetails\s*>\s*:last-child\s*{[^}]*text-overflow:\s*ellipsis;/s);
    });
});
