/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { fanout } from '../../api/fanout.js';
import { NETWORK_COINS, btcCoin } from '../../api/networks.js';

export async function loadHome(client, network, coins) {
    if (!Object.hasOwn(NETWORK_COINS, network)) {
        throw new RangeError(`Invalid network: ${network}`);
    }

    const networkCoins = NETWORK_COINS[network];
    let selectedCoins = networkCoins;
    if (coins !== undefined) {
        if (!Array.isArray(coins) || coins.length === 0) {
            throw new RangeError(`Invalid coins for network: ${network}`);
        }
        if (coins.some((coin) => !networkCoins.includes(coin))) {
            throw new RangeError(`Invalid coins for network: ${network}`);
        }
        selectedCoins = networkCoins.filter((coin) => coins.includes(coin));
    }

    const chainsRead = fanout(selectedCoins, async (coin) => {
        const params = { COIN: coin };
        const [networkBody, blocks, actions, sends, mints, issues] = await Promise.all([
            client.readNetwork(coin),
            client.read('blocks', params, { query: { limit: 8 } }),
            client.read('actions', params, { query: { limit: 1 } }),
            client.read('sends', params, { query: { limit: 8 } }),
            client.read('mints', params, { query: { limit: 8 } }),
            client.read('issues', params, { query: { limit: 8 } }),
        ]);

        return {
            network: networkBody,
            actionsTotal: actions.total,
            blocks: Array.isArray(blocks.data) ? blocks.data : [],
            latest: [sends, mints, issues].flatMap(({ data }) => (
                Array.isArray(data) ? data : []
            )),
        };
    });
    const bitcoinCoin = btcCoin(network);
    const xchainRead = selectedCoins.includes(bitcoinCoin)
        ? client.read('token', {
            COIN: bitcoinCoin,
            QUERY: 'XCHAIN',
        }).then(
            (body) => ({ ok: true, body }),
            (error) => ({ ok: false, error })
        )
        : Promise.resolve({ ok: false, skipped: true });

    const [chainReads, xchain] = await Promise.all([chainsRead, xchainRead]);
    const chains = chainReads.map(({ coin, ok, data, error }) => (
        ok ? { coin, ok, ...data } : { coin, ok, error }
    ));

    return { chains, xchain };
}

export const FEE_UNITS = Object.freeze({
    BTC: 'sats/vB',
    DOGE: 'koinu/byte',
    LTC: 'lits/byte',
});

export function newestAcross(chains, count = 8) {
    let order = 0;
    const rows = chains.flatMap(({ coin, rows: chainRows }) => {
        if (!Array.isArray(chainRows)) return [];

        return chainRows.map((row) => ({
            order: order++,
            row: { ...row, coin },
        }));
    });

    return rows
        .sort((a, b) => Number(b.row.timestamp) - Number(a.row.timestamp) || a.order - b.order)
        .slice(0, count)
        .map(({ row }) => row);
}

export function sumTotals(values) {
    return values.reduce((sum, value) => {
        const number = Number(value);
        return Number.isFinite(number) ? sum + number : sum;
    }, 0);
}

export function feeUnit(base) {
    return Object.hasOwn(FEE_UNITS, base) ? FEE_UNITS[base] : 'base units';
}
