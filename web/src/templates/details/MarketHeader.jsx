// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useState } from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { ArrowLeftRight } from 'lucide-react';
import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf, networkOf } from '../../api/networks.js';
import { fiat } from '../../money/fiat.js';
import { Card } from '../../parts/Card.jsx';
import styles from './marketHeader.module.css';

const CHAIN = Object.freeze({
    BTC: ['bitcoin', '#F7931A'],
    DOGE: ['dogecoin', '#C2A633'],
    LTC: ['litecoin', '#345D9D'],
});

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

function isChainCoin(coin, tick) {
    return tick === baseOf(coin);
}

function chainDescriptor(coin) {
    const base = baseOf(coin);
    const [name, color] = CHAIN[base] || ['chain', 'var(--xc-text-muted)'];
    return {
        id: `${name}-${networkOf(coin) || 'mainnet'}`,
        coin: base,
        color,
        displayName: base,
    };
}

function assetHref(coin, tick) {
    return isChainCoin(coin, tick)
        ? `/${encodeURIComponent(coin)}`
        : `/${encodeURIComponent(coin)}/token/${encodeURIComponent(tick)}`;
}

function PairAsset({ coin, tick }) {
    if (isChainCoin(coin, tick)) {
        return (
            <span className={styles.chainAsset} aria-hidden="true">
                <ChainBadge descriptor={chainDescriptor(coin)} />
            </span>
        );
    }

    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }

    return (
        <img
            className={styles.tokenAsset}
            src={tokenIconUrl(coin, tick) || DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width="44"
            height="44"
            loading="lazy"
            decoding="async"
        />
    );
}

function PairLink({ coin, tick, className = '' }) {
    return (
        <a className={className} href={assetHref(coin, tick)}>
            {tick}
        </a>
    );
}

function signedPercent(value) {
    if (value == null || value === '') return '–';
    const number = Number(value);
    if (!Number.isFinite(number)) return '–';
    return `${number > 0 ? '+' : ''}${value}%`;
}

function changeClass(value) {
    const number = Number(value);
    if (number > 0) return styles.positive;
    if (number < 0) return styles.negative;
    return styles.neutral;
}

function Stat({ label, children }) {
    return (
        <div className={styles.stat}>
            <span className={styles.statLabel}>{label}</span>
            <span className={styles.statValue}>{children}</span>
        </div>
    );
}

export function MarketHeader({ data, coin, client }) {
    const tick1 = data?.tick1 ?? '';
    const tick2 = data?.tick2 ?? '';
    const quoteIsChain = isChainCoin(coin, tick2);
    const numericPrice = Number(data?.tick1_price);
    const hasPrice = data?.tick1_price != null
        && data.tick1_price !== ''
        && Number.isFinite(numericPrice)
        && numericPrice !== 0;
    const [network, setNetwork] = useState(null);

    useEffect(() => {
        let current = true;
        setNetwork(null);
        if (!quoteIsChain) return () => { current = false; };

        async function loadNetwork() {
            try {
                const result = await client.readNetwork(coin);
                if (current) setNetwork(result);
            } catch {
                if (current) setNetwork(null);
            }
        }

        loadNetwork();
        return () => { current = false; };
    }, [client, coin, quoteIsChain]);

    const flipLabel = `Flip to ${tick2} / ${tick1}`;
    const statValue = (value) => (
        hasPrice && value != null && value !== '' ? value : '–'
    );
    const usdValue = quoteIsChain && hasPrice
        ? fiat(data.tick1_price, network?.coin?.price?.usd)
        : '';

    return (
        <Card className={styles.card}>
            <div className={styles.bar}>
                <div className={styles.identity}>
                    <div className={styles.assets}>
                        <PairAsset coin={coin} tick={tick1} />
                        <PairAsset coin={coin} tick={tick2} />
                    </div>
                    <div className={styles.pairText}>
                        <div className={styles.titleLine}>
                            <h1 className={styles.title}>
                                <PairLink coin={coin} tick={tick1} />
                                <span aria-hidden="true"> / </span>
                                <PairLink coin={coin} tick={tick2} />
                            </h1>
                            <a
                                className={styles.flip}
                                href={`/${encodeURIComponent(coin)}/market/${encodeURIComponent(tick2)}/${encodeURIComponent(tick1)}`}
                                aria-label={flipLabel}
                                title={flipLabel}
                            >
                                <ArrowLeftRight aria-hidden="true" width="16" height="16" />
                            </a>
                        </div>
                        <div className={styles.subtitle}>{tick1} priced in {tick2}</div>
                    </div>
                </div>

                <div className={styles.quote}>
                    {hasPrice ? (
                        <>
                            <div className={styles.priceLine}>
                                <span className={styles.price}>{data.tick1_price}</span>
                                <span className={styles.unit}>{tick2}</span>
                                <span className={changeClass(data.tick1_24hr_change)}>
                                    {signedPercent(data.tick1_24hr_change)}
                                </span>
                            </div>
                            {usdValue ? <div className={styles.fiat}>{usdValue}</div> : null}
                        </>
                    ) : (
                        <div className={styles.noTrades}>No trades yet</div>
                    )}
                </div>

                <div className={styles.stats}>
                    <Stat label="24h high">{statValue(data?.tick1_24hr_high)}</Stat>
                    <Stat label="24h low">{statValue(data?.tick1_24hr_low)}</Stat>
                    <Stat label="24h volume">
                        {statValue(data?.tick1_24hr_volume)}{hasPrice ? ` ${tick1}` : ''}
                    </Stat>
                </div>
            </div>
        </Card>
    );
}
