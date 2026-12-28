// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { baseOf, CHAIN_LABELS, NETWORK_LABELS, networkOf } from '../api/networks.js';
import { ChainChip } from './ChainChip.jsx';

const CHAIN_IDS = Object.freeze({
    BTC: 'bitcoin',
    DOGE: 'dogecoin',
    LTC: 'litecoin',
});

// The "Blockchain" header field every record page shows, such as "Dogecoin Mainnet".
export function chainField(coin, coinName) {
    const base = baseOf(coin) ?? coin;
    const networkName = NETWORK_LABELS[networkOf(coin)] ?? '';
    const name = coinName ?? CHAIN_LABELS[base] ?? base;
    const descriptor = {
        id: `${CHAIN_IDS[base] ?? base.toLowerCase()}-${networkOf(coin) ?? 'mainnet'}`,
        coin: base,
        color: 'var(--xc-brand-blue)',
        displayName: `${name} ${networkName}`.trim(),
    };

    return <ChainChip descriptor={descriptor} />;
}
