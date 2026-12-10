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
import {
    actionRows,
    homeRowLimit,
    loadHomeActionsPage,
    loadHomeBlocksPage,
    newestAcross,
} from '../../lists/multiChain.js';

export {
    homeRowLimit,
    loadHomeActionsPage,
    loadHomeBlocksPage,
    newestAcross,
};

async function readLegacyHome(coin, limit, read, readNetwork) {
    const params = { COIN: coin };
    const [network, blocks, history, actions] = await Promise.all([
        readNetwork(coin),
        read('blocks', params, { query: { limit } }),
        read('history', params, { query: { limit } }),
        read('actions', params, { query: { limit } }),
    ]);
    return { network, blocks, history, actionsTotal: actions.total, actions };
}

async function readHomeChain(coin, limit, read, readNetwork) {
    try {
        const body = await read('home', { COIN: coin }, { query: { limit } });
        return body;
    } catch (error) {
        // Fall back only when an older server has no aggregate route. Other
        // failures retain their status and isolate this chain through fanout.
        const unsupportedClient = error?.message === 'Unexpected resource: home';
        if (error?.status !== 404 && !unsupportedClient) throw error;
        return readLegacyHome(coin, limit, read, readNetwork);
    }
}

export async function loadHome(client, network, coins, read = client.read, storage) {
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

    const limit = homeRowLimit(storage);
    const readNetwork = read === client.read && typeof client.readNetwork === 'function'
        ? client.readNetwork
        : (coin) => read('network', { COIN: coin });
    const chainsRead = fanout(selectedCoins, async (coin) => {
        const { network: networkBody, blocks, history, actionsTotal, actions } =
            await readHomeChain(coin, limit, read, readNetwork);

        return {
            network: networkBody,
            actionsTotal,
            blocksTotal: blocks.total,
            blocks: Array.isArray(blocks.data) ? blocks.data : [],
            latest: actionRows(coin, history, actions ?? { data: [] }),
        };
    });
    const bitcoinCoin = btcCoin(network);
    const xchainRead = selectedCoins.includes(bitcoinCoin)
        ? read('token', {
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

export function sumTotals(values) {
    return values.reduce((sum, value) => {
        const number = Number(value);
        return Number.isFinite(number) ? sum + number : sum;
    }, 0);
}

export function feeUnit(base) {
    return Object.hasOwn(FEE_UNITS, base) ? FEE_UNITS[base] : 'base units';
}
