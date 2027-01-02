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
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from '../../src/pages/home/HomePage.jsx';
import styles from '../../src/pages/home/home.module.css';
import { pendingTotal } from '../../src/pages/home/statCards.js';
import { AllChainsMempoolPage } from '../../src/pages/mempool/AllChainsMempoolPage.jsx';
import { setPreference } from '../../src/shell/preferences.js';
import { menuLinks } from '../../src/shell/menuLinks.js';

const liveFeed = { subscribe: () => () => {} };
const never = new Promise(() => {});
const PRICE_ROWS = [['XCHAIN/USD', '0.44595610'], ['BTC/USD', '48516.71000000']].map(([coin_pair, price]) => ({
    block_timestamp: '1798480200', coin_pair, price, round_number: '29189', status: 'finalized', validator_count: 4,
}));

function rows(count, name) {
    return Array.from({ length: count }, (_, index) => ({
        action: 'SEND', data: 'SEND|0|TOK|1|x', first_seen: index, source: 'x', tx_hash: `${name}-${index}`,
    }));
}

// Answers the home and Mempool reads from the same waiting rows of each chain
function clientFor(chains, { fail = () => false, pending = null, prices = [] } = {}) {
    return { read: vi.fn((endpoint, { COIN }, { query = {} } = {}) => {
        const { unconfirmed = 0, mined = 0 } = chains[COIN] ?? {};
        if (fail(endpoint, COIN)) return Promise.reject(new Error(`${COIN} ${endpoint} unavailable`));
        if (endpoint === 'pending') {
            return pending ?? Promise.resolve({ data: rows(mined, 'mined'), total: mined });
        }
        if (endpoint === 'mempool') {
            const start = ((query.page ?? 1) - 1) * query.limit;
            return Promise.resolve({
                data: rows(Math.min(unconfirmed, 500), 'new').slice(start, start + query.limit),
                total: Math.min(unconfirmed, 500),
            });
        }
        if (endpoint === 'priceSnapshots') return Promise.resolve({ data: prices });
        if (endpoint === 'token') return Promise.resolve({ market: { price: '0.00000100', floor: '0.00000100' } });
        if (endpoint !== 'home') return Promise.resolve({ data: [], total: 0 });
        return Promise.resolve({
            network: { network: { block: 1, unconfirmed }, totals: {} },
            blocks: { total: 0, data: [] },
            history: { total: 0, data: [] },
            actionsTotal: 10,
        });
    }) };
}

async function actionsBox() {
    const stats = await screen.findByRole('region', { name: 'Network statistics' });
    return stats.children[1];
}

async function homeLink(client, network = 'mainnet') {
    render(<HomePage network={network} client={client} />);
    return within(await actionsBox()).findByRole('link');
}

async function mempoolNumber(client) {
    cleanup();
    render(<AllChainsMempoolPage network="mainnet" client={client} liveFeed={liveFeed} />);
    const stats = screen.getByRole('region', { name: 'Mempool statistics' });
    await waitFor(() => expect(stats.textContent).not.toContain('Loading'));
    return stats.textContent.replace('Unconfirmed Actions', '');
}

// Lets every settled read reach the page
const settle = () => new Promise((resolve) => { setTimeout(resolve, 20); });

afterEach(() => {
    cleanup();
    localStorage.clear();
    setPreference('chain', 'all');
    window.history.replaceState(null, '', '/');
});

describe('waiting actions on the home page', () => {
    it.each([
        ['every chain', 'all', { BTC: { unconfirmed: 120 }, DOGE: { unconfirmed: 3 }, LTC: { unconfirmed: 1 } }, '124'],
        ['one chain', 'DOGE', { BTC: { unconfirmed: 120 }, DOGE: { unconfirmed: 3 } }, '3'],
        ['mined actions the indexer has not reached', 'all', { BTC: { unconfirmed: 5, mined: 7 }, LTC: { mined: 2 } }, '14'],
        ['nothing waiting', 'all', {}, '0'],
        ['more than the Mempool page lists', 'all', { BTC: { unconfirmed: 900 }, LTC: { unconfirmed: 1 } }, '501'],
    ])('shows the Mempool page number for %s', async (_case, chain, chains, number) => {
        setPreference('chain', chain);
        const client = clientFor(chains);
        const link = await homeLink(client);

        expect(link.textContent).toBe(`${number} pending`);
        expect(link.getAttribute('aria-label')).toBe(`${number} pending actions`);
        expect(await mempoolNumber(client)).toBe(number);
    });

    it.each([
        ['all', 'Across BTC, DOGE and LTC'],
        ['BTC', 'On BTC'],
        ['DOGE', 'On DOGE'],
    ])('stands on its own line below the gray line for %s', async (chain, gray) => {
        setPreference('chain', chain);
        const link = await homeLink(clientFor({ BTC: { unconfirmed: 2 }, DOGE: { unconfirmed: 2 } }));
        const lines = link.parentElement;

        expect([...lines.children].map((line) => line.textContent))
            .toEqual([gray, chain === 'all' ? '4 pending' : '2 pending']);
        expect(lines.className).toBe(styles.subLines);
        expect(lines.parentElement.children).toHaveLength(1);
    });

    it('has the build of the fee price box beside it', async () => {
        await homeLink(clientFor({ BTC: { unconfirmed: 2 } }, { prices: PRICE_ROWS }));
        const [price, actions] = screen.getByRole('region', { name: 'Network statistics' }).children;
        const build = (node) => [node.tagName, node.className, [...node.children].map(build)];
        const link = within(price).getByRole('link');
        link.replaceChildren('Agreed');

        expect(price.textContent).toMatch(/^XCHAIN fee price.*Floor .*Agreed$/);
        expect(build(actions)).toEqual(build(price));
    });

    it.each(['mainnet', 'testnet', 'regtest'])('leads to the %s Mempool page of the menu', async (network) => {
        const link = await homeLink(clientFor({}), network);
        const menu = JSON.stringify(menuLinks({ network }));

        expect(link.getAttribute('href')).toBe(`/${network}/mempool`);
        expect(menu).toContain(`"href":"/${network}/mempool"`);
    });

    it.each(['home', 'pending'])('shows no number when the %s read of one chain fails', async (endpoint) => {
        const client = clientFor(
            { BTC: { unconfirmed: 120 } },
            { fail: (name, coin) => name === endpoint && coin === 'DOGE' },
        );
        render(<HomePage network="mainnet" client={client} />);
        const box = await actionsBox();
        await settle();

        expect(within(box).queryByRole('link')).toBeNull();
        expect(box.textContent).not.toContain('pending');
        expect(box.textContent).toContain('Across BTC, DOGE and LTC');
    });

    it('shows the page before the count and keeps the line free', async () => {
        let answer;
        const pending = new Promise((resolve) => { answer = resolve; });
        render(<HomePage network="mainnet" client={clientFor({ BTC: { unconfirmed: 4 } }, { pending })} />);
        const box = await actionsBox();
        expect(box.textContent).toBe('Actions30Across BTC, DOGE and LTC\u00a0');

        answer({ data: [], total: 0 });
        await within(box).findByRole('link');
        expect(box.textContent).toBe('Actions30Across BTC, DOGE and LTC4 pending');
    });

    it('starts one count read for each chain after the other reads and never repeats it', async () => {
        const client = clientFor({}, { pending: never });
        render(<HomePage network="mainnet" client={client} />);
        await actionsBox();
        await settle();

        expect(client.read.mock.calls.map(([name]) => name)).toEqual([
            'home', 'home', 'home', 'token', 'priceSnapshots', 'pending', 'pending', 'pending',
        ]);
    });
});

describe('pendingTotal', () => {
    const chain = (unconfirmed) => ({ ok: true, network: { network: { unconfirmed } } });
    const none = { ok: true, data: { data: [], total: 0 } };

    it('adds two chains', () => {
        expect(pendingTotal([chain(4), chain('5')], [none, none])).toBe(9);
    });

    it.each([
        ['a count the server does not know', [chain(4), chain(null)], [none, none]],
        ['a server without the count', [chain(4), chain(undefined)], [none, none]],
        ['reads still on the way', [chain(4)], null],
        ['no chain', [], []],
    ])('is unknown for %s', (_case, chains, reads) => {
        expect(pendingTotal(chains, reads)).toBeNull();
    });
});
