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

import { baseOf } from '../../api/networks.js';
import { countFromResponse } from '../../lists/useTabCounts.js';
import { fiat } from '../../money/fiat.js';
import { WINDOW_ROWS } from '../mempool/loadPending.js';
import { feeUnit, sumTotals } from './loadHome.js';
import { hasTrades } from '../token/loadToken.js';
import { resolveRoundPrice } from '../prices/priceLanding.js';

const BASES = ['BTC', 'DOGE', 'LTC'];

function chainAt(chains, index) {
    return Array.isArray(chains) ? chains[index] : undefined;
}

function blockEntry(chains, index, base = BASES[index]) {
    const chain = chainAt(chains, index);
    return {
        base,
        ...(chain?.coin ? { coin: chain.coin } : {}),
        height: chain?.ok ? Number(chain.network?.network?.block) : null,
    };
}

function feeEntry(chains, index, base = BASES[index]) {
    const chain = chainAt(chains, index);
    return {
        base,
        amount: chain?.ok ? chain.network?.fee?.low : null,
        unit: feeUnit(base),
    };
}

function priceCard(chains, xchain, dynamic, { priceRound, priceLoading }, currency) {
    if (priceLoading) return { label: 'XCHAIN price', value: null, sub: null };
    const btc = dynamic
        ? chains.find((chain) => baseOf(chain.coin) === 'BTC')
        : chainAt(chains, 0);
    const market = xchain?.body?.market;
    const xchainPrice = resolveRoundPrice(priceRound, 'XCHAIN', currency).price;
    if (!btc?.ok && xchainPrice === null) return { label: 'XCHAIN price', value: null, sub: null };
    if (xchainPrice === null && (!xchain?.ok || !hasTrades(market?.price))) {
        return { label: 'XCHAIN price', value: null, sub: { noTrades: true } };
    }
    const nativePrice = resolveRoundPrice(priceRound, 'BTC', currency).price
        ?? (currency === 'USD' ? btc?.network?.coin?.price?.usd : null);
    const floor = fiat(market?.floor, nativePrice, currency);
    return xchainPrice === null
        ? { label: 'XCHAIN price', value: fiat(market.price, nativePrice, currency), sub: { floor } }
        : { label: 'XCHAIN fee price', value: fiat(1, xchainPrice, currency), sub: { floor, round: priceRound } };
}

function actionsSub(bases) {
    if (bases.length === 1) return `On ${bases[0]}`;
    if (bases.length === 2) return `Across ${bases[0]} and ${bases[1]}`;
    return `Across ${bases.slice(0, -1).join(', ')} and ${bases.at(-1)}`;
}

// One chain's count as the Mempool page lists it: the unconfirmed rows plus the
// mined rows the indexer has not reached. Null when either part is unknown.
function chainPending(chain, read) {
    const unconfirmed = chain?.ok ? chain.network?.network?.unconfirmed : null;
    if (unconfirmed == null || !Number.isFinite(Number(unconfirmed)) || !read?.ok) return null;
    return Math.min(Number(unconfirmed), WINDOW_ROWS) + countFromResponse(read.data);
}

export function pendingTotal(chains, reads) {
    if (!Array.isArray(chains) || chains.length === 0 || !Array.isArray(reads)) return null;
    const counts = chains.map((chain, index) => chainPending(chain, reads[index]));
    return counts.includes(null) ? null : sumTotals(counts);
}

export function statCards({
    chains = [], xchain = {}, pendingReads = null, priceRound = null, priceLoading = false,
} = {}, currency = 'USD') {
    const successful = Array.isArray(chains) ? chains.filter((chain) => chain?.ok) : [];
    const dynamic = Array.isArray(chains)
        && chains.length > 0
        && chains.every((chain) => chain?.coin);
    const bases = dynamic ? chains.map((chain) => baseOf(chain.coin)) : BASES;
    const blocks = bases.map((base, index) => blockEntry(chains, index, base));
    const fees = bases.map((base, index) => feeEntry(chains, index, base));

    return [
        priceCard(chains, xchain, dynamic, { priceRound, priceLoading }, currency),
        {
            label: 'Actions',
            value: sumTotals(successful.map((chain) => chain.actionsTotal)),
            sub: dynamic ? actionsSub(bases) : 'Across BTC, DOGE and LTC',
            pending: pendingTotal(chains, pendingReads),
        },
        {
            label: 'Tokens',
            value: sumTotals(successful.map((chain) => chain.network?.totals?.tokens)),
            sub: null,
        },
        { label: 'Latest blocks', value: blocks[0], sub: blocks.slice(1) },
        { label: 'Fees', value: fees[0], sub: fees.slice(1) },
    ];
}
