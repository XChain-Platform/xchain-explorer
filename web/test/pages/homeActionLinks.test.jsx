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

function initialHome() {
    return {
        network: {
            coin: { price: { usd: 1 } }, fee: { low: 1 },
            network: { block: 1 }, totals: { tokens: 1 },
        },
        blocks: { data: [], total: 0 },
        history: {
            total: 2,
            data: [
                {
                    action: 'SEND', action_index: 2,
                    details: { amount: 1, destination: 'tb1qdestination', source: 'tb1qsource', tick: 'XCHAIN' },
                    timestamp: 2, tx_hash: 'send',
                },
                {
                    action: 'XBRIDGE', action_index: 1,
                    details: { dest_chain: 'DOGE', source: 'tb1qsource' },
                    timestamp: 1, tx_hash: 'xbridge',
                },
            ],
        },
        actionsTotal: 2,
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
                    data: [
                        {
                            action: 'SEND',
                            action_index: 2,
                            details: {
                                amount: 1,
                                destination: 'tb1qdestination',
                                tick: 'XCHAIN',
                            },
                            timestamp: 2,
                            tx_hash: 'send',
                        },
                        {
                            action: 'XBRIDGE',
                            action_index: 1,
                            details: { dest_chain: 'DOGE' },
                            timestamp: 1,
                            tx_hash: 'xbridge',
                        },
                    ],
                };
            }
            if (resource === 'actions') {
                return {
                    total: 2,
                    data: [
                        { action_index: 2, source: 'tb1qsource' },
                        { action_index: 1, source: 'tb1qsource' },
                    ],
                };
            }
            if (resource === 'token') return { market: {} };
            throw new Error(`Unexpected resource: ${resource}`);
        },
    };
}

function actionRows() {
    return within(screen.getByRole('list', { name: 'Latest Actions' }))
        .getAllByRole('listitem');
}

afterEach(() => {
    cleanup();
    localStorage.clear();
});

describe('home action list links', () => {
    it('links supported action badges to the per-coin action list', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} />);

        const link = await screen.findByRole('link', { name: 'SEND list' });

        expect(link.getAttribute('href')).toBe('/TBTC/sends');
        expect(link.hasAttribute('title')).toBe(false);
    });

    it('leaves unsupported action badges as plain text', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} />);

        await screen.findByRole('list', { name: 'Latest Actions' });
        const row = actionRows().find((candidate) => (
            candidate.firstElementChild.textContent === 'XBRIDGE'
        ));
        const badge = row.firstElementChild;

        expect(badge.closest('a')).toBeNull();
        expect(badge.querySelector('a')).toBeNull();
    });

    it('links every action row to its per-coin action page', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} />);

        await screen.findByRole('list', { name: 'Latest Actions' });
        actionRows().forEach((row) => {
            const index = row.firstElementChild.textContent === 'SEND' ? 2 : 1;
            const link = within(row).getByRole('link', { name: `View action ${index}` });

            expect(link.getAttribute('href')).toBe(`/TBTC/action/${index}`);
        });
    });

    it('keeps badge, details, age, and view link in that order', async () => {
        localStorage.setItem('xchain-explorer.pref.chain', 'BTC');
        render(<HomePage network="testnet" client={actionClient()} />);

        await screen.findByRole('list', { name: 'Latest Actions' });
        actionRows().forEach((row) => {
            expect(row.children).toHaveLength(4);
            expect(['SEND', 'XBRIDGE']).toContain(row.children[0].textContent);
            expect(row.children[1].classList.contains(styles.actionDetails)).toBe(true);
            expect(row.children[2].classList.contains(styles.age)).toBe(true);
            expect(row.children[3].getAttribute('aria-label')).toMatch(/^View action [12]$/);
        });
    });
});
