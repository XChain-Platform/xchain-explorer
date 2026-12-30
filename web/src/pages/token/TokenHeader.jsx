// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { AssetMark } from '@xchain-wallet/core/ui/AssetMark.jsx';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf, NETWORK_LABELS, networkOf } from '../../api/networks.js';
import { multiplyDecimals } from '../../money/decimal.js';
import { fiat } from '../../money/fiat.js';
import { Card } from '../../parts/Card.jsx';
import { EllipsisText } from '../../parts/EllipsisText.jsx';
import { HeaderLine } from '../../parts/HeaderLine.jsx';
import { SheetRows } from '../../parts/SheetRows.jsx';
import { amt } from '../../parts/format.js';
import { usePreference } from '../../shell/preferences.js';
import { PriceAgreement } from '../prices/FeePrice.jsx';
import { resolveRoundPrice } from '../prices/priceLanding.js';
import entityStyles from '../../parts/entityHeader.module.css';
import { hasTrades, isFeeToken, marketSide, padlock, tokenTitle } from './loadToken.js';
import styles from './token.module.css';

const CHAIN_NAMES = Object.freeze({ BTC: 'Bitcoin', DOGE: 'Dogecoin', LTC: 'Litecoin' });
const CHAIN_IDS = Object.freeze({ BTC: 'bitcoin', DOGE: 'dogecoin', LTC: 'litecoin' });

function chainDescriptor(coin, network) {
    const base = baseOf(coin);
    const networkName = NETWORK_LABELS[networkOf(coin)] ?? '';
    const chainName = network?.coin?.name || CHAIN_NAMES[base] || base || coin;
    return {
        id: `${CHAIN_IDS[base] || String(base).toLowerCase()}-${networkOf(coin)}`,
        coin: base,
        color: 'var(--xc-text-muted)',
        displayName: `${chainName} ${networkName}`.trim(),
    };
}

function LockIcon({ locked }) {
    const shackle = locked ? 'M8 11V7a4 4 0 0 1 8 0v4' : 'M8 11V7a4 4 0 0 1 7.5-2';
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.lockIcon}>
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d={shackle} />
        </svg>
    );
}

function SupplyLock({ token }) {
    const status = padlock(token);
    return (
        <span className={`${styles.lock} ${status.locked ? styles.locked : styles.unlocked}`}>
            <LockIcon locked={status.locked} />
            {status.label}
        </span>
    );
}

function TokenHeading(props) {
    return <EllipsisText as="h1" {...props} />;
}

function CoinValue({ value, unit, unitPrice, currency, holding = false }) {
    const fiatText = fiat(value, unitPrice, currency, { holding });
    return (
        <span className={styles.coinValue}>
            <span>{amt(value)} {unit}</span>
            {fiatText ? <span className={styles.fiat}>{fiatText}</span> : null}
        </span>
    );
}

function MarketRows({ token, network, market, priceRound, currency }) {
    const price = token?.market?.price;
    if (!hasTrades(price)) {
        return ['Market cap', 'Price', 'Floor', '24h volume'].map((label) => ({
            label,
            value: <span className={styles.muted}>No trades yet</span>,
        }));
    }

    const side = marketSide(market, token?.info?.tick);
    const unit = baseOf(token?.info?.coin);
    const nativePrice = resolveRoundPrice(priceRound, unit, currency).price
        ?? (currency === 'USD' ? network?.coin?.price?.usd : null);
    const marketCap = multiplyDecimals(price, token?.supply?.current);
    return [
        { label: 'Market cap', value: <CoinValue holding value={marketCap} unit={unit} unitPrice={nativePrice} currency={currency} /> },
        { label: 'Price', value: <CoinValue value={price} unit={unit} unitPrice={nativePrice} currency={currency} /> },
        { label: 'Floor', value: <CoinValue value={token?.market?.floor} unit={unit} unitPrice={nativePrice} currency={currency} /> },
        {
            label: '24h volume',
            value: amt(side ? market?.[`${side}_24hr_volume`] : null, token?.info?.decimals),
        },
    ];
}

function FeePrice({ coin, priceRound, priceLoading, currency }) {
    const { price } = resolveRoundPrice(priceRound, 'XCHAIN', currency);
    let missing = null;
    if (priceLoading) missing = 'Loading';
    else if (price === null) missing = 'Unavailable right now';
    if (missing) return <span className={styles.muted}>{missing}</span>;

    return (
        <span className={styles.feePrice}>
            <span>{fiat(1, price, currency)}</span>
            <small><PriceAgreement round={priceRound} coin={coin} /></small>
        </span>
    );
}

export function TokenHeader({
    token, network, market = null, tis = null, imageUrl = null, priceRound = null, priceLoading = false,
}) {
    const currency = usePreference('fiat');
    const tick = token?.info?.tick ?? '';
    const owner = token?.info?.owner;
    const title = tokenTitle(tis?.name, tick);
    const descriptor = chainDescriptor(token?.info?.coin, network);
    const decimals = token?.info?.decimals ?? token?.supply?.decimals;
    const fallbackImage = token?.info?.coin ? apiClient.url('icon', {
        BASE: baseOf(token.info.coin),
        network: networkOf(token.info.coin),
        tick,
    }) : null;
    const leftRows = [
        {
            label: 'Blockchain',
            value: <ChainBadge descriptor={descriptor} showName />,
        },
        { label: 'Current supply', value: amt(token?.supply?.current, decimals) },
        {
            label: 'Max supply',
            value: (
                <span className={styles.supplyLock}>
                    <span>{amt(token?.supply?.max, decimals)}</span>
                    <SupplyLock token={token} />
                </span>
            ),
        },
        {
            label: 'Owner',
            value: owner ? (
                <a
                    href={`/${encodeURIComponent(token.info.coin)}/address/${encodeURIComponent(owner)}`}
                    title={owner}
                >
                    <span style={{ display: 'block', minWidth: 0 }}>
                        <AddressText address={owner} />
                    </span>
                </a>
            ) : (
                <span style={{ display: 'block', minWidth: 0 }}>
                    <AddressText address={owner} />
                </span>
            ),
        },
    ];

    const rightRows = MarketRows({ token, network, market, priceRound, currency });
    if (isFeeToken(token)) {
        rightRows.push({
            label: 'Fee price',
            value: (
                <FeePrice
                    coin={token.info.coin}
                    priceRound={priceRound}
                    priceLoading={priceLoading}
                    currency={currency}
                />
            ),
        });
    }

    return (
        <Card className={entityStyles.card}>
            <div className={entityStyles.shell}>
                <div className={entityStyles.art}>
                    <AssetMark
                        chainId={descriptor.id}
                        tick={tick}
                        imageUrl={imageUrl || fallbackImage}
                    />
                </div>
                <div className={entityStyles.main}>
                    <HeaderLine
                        title={title.title}
                        titleAs={TokenHeading}
                        sub={title.sub ? <EllipsisText>{title.sub}</EllipsisText> : null}
                        className={entityStyles.identity}
                    />
                    <div className={entityStyles.sheet}>
                        <SheetRows rows={leftRows} />
                        <SheetRows rows={rightRows} />
                    </div>
                </div>
            </div>
        </Card>
    );
}
