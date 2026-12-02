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
import { fiat } from '../../money/fiat.js';
import { feeUnit, sumTotals } from './loadHome.js';
import { hasTrades } from '../token/loadToken.js';

const BASES = ['BTC', 'DOGE', 'LTC'];

function chainAt(chains, index) {
    return Array.isArray(chains) ? chains[index] : undefined;
}

function blockEntry(chains, index, base = BASES[index]) {
    const chain = chainAt(chains, index);
    return {
        base,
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

function priceCard(chains, xchain, dynamic) {
    const btc = dynamic
        ? chains.find((chain) => baseOf(chain.coin) === 'BTC')
        : chainAt(chains, 0);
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

function actionsSub(bases) {
    if (bases.length === 1) return `On ${bases[0]}`;
    if (bases.length === 2) return `Across ${bases[0]} and ${bases[1]}`;
    return `Across ${bases.slice(0, -1).join(', ')} and ${bases.at(-1)}`;
}

export function statCards({ chains = [], xchain = {} } = {}) {
    const successful = Array.isArray(chains) ? chains.filter((chain) => chain?.ok) : [];
    const dynamic = Array.isArray(chains)
        && chains.length > 0
        && chains.every((chain) => chain?.coin);
    const bases = dynamic ? chains.map((chain) => baseOf(chain.coin)) : BASES;
    const blocks = bases.map((base, index) => blockEntry(chains, index, base));
    const fees = bases.map((base, index) => feeEntry(chains, index, base));

    return [
        priceCard(chains, xchain, dynamic),
        {
            label: 'Actions',
            value: sumTotals(successful.map((chain) => chain.actionsTotal)),
            sub: dynamic ? actionsSub(bases) : 'Across BTC, DOGE and LTC',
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
