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

import { fiat } from '../../money/fiat.js';
import { feeUnit, sumTotals } from './loadHome.js';
import { hasTrades } from '../token/loadToken.js';

const BASES = ['BTC', 'DOGE', 'LTC'];

function chainAt(chains, index) {
    return Array.isArray(chains) ? chains[index] : undefined;
}

function blockEntry(chains, index) {
    const chain = chainAt(chains, index);
    return {
        base: BASES[index],
        height: chain?.ok ? Number(chain.network?.network?.block) : null,
    };
}

function feeEntry(chains, index) {
    const chain = chainAt(chains, index);
    const base = BASES[index];
    return {
        base,
        amount: chain?.ok ? chain.network?.fee?.low : null,
        unit: feeUnit(base),
    };
}

function priceCard(chains, xchain) {
    const btc = chainAt(chains, 0);
    if (!btc?.ok) return { label: 'XCHAIN price', value: null, sub: null };

    const market = xchain?.body?.market;
    if (!xchain?.ok || !hasTrades(market?.price)) {
        return { label: 'XCHAIN price', value: null, sub: { noTrades: true } };
    }

    const usd = btc.network?.coin?.price?.usd;
    return {
        label: 'XCHAIN price',
        value: fiat(market.price, usd),
        sub: { floor: fiat(market.floor, usd) },
    };
}

export function statCards({ chains = [], xchain = {} } = {}) {
    const successful = Array.isArray(chains) ? chains.filter((chain) => chain?.ok) : [];
    const blocks = BASES.map((_base, index) => blockEntry(chains, index));
    const fees = BASES.map((_base, index) => feeEntry(chains, index));

    return [
        priceCard(chains, xchain),
        {
            label: 'Actions',
            value: sumTotals(successful.map((chain) => chain.actionsTotal)),
            sub: 'Across BTC, DOGE and LTC',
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
