// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { baseOf, btcCoin, NETWORK_COINS } from '../../api/networks.js';
import { AreaChart } from '../../parts/landing/AreaChart.jsx';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { dayLabel, priceText } from './priceLanding.js';
import styles from './coinPriceCards.module.css';

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

function ChainIcon({ network, asset }) {
    if (asset === 'XCHAIN') {
        function useDefaultIcon(event) {
            if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
                event.currentTarget.src = DEFAULT_TOKEN_ICON;
            }
        }

        return (
            <img
                className={styles.tokenIcon}
                src={tokenIconUrl(btcCoin(network), 'XCHAIN')}
                onError={useDefaultIcon}
                alt=""
                width="28"
                height="28"
                loading="lazy"
                decoding="async"
            />
        );
    }

    const chainCoin = NETWORK_COINS[network]?.find((coin) => baseOf(coin) === asset);
    if (!chainCoin) return null;
    return <ChainBadge descriptor={chainDescriptor(chainCoin)} size="md" />;
}

function ChangePill({ change }) {
    if (change === null) return <span className={styles.noData}>no data</span>;

    const Icon = change.direction === 'up'
        ? TrendingUp
        : change.direction === 'down' ? TrendingDown : Minus;
    const toneClass = styles[change.direction] ?? styles.flat;
    return (
        <span className={`${styles.changePill} ${toneClass}`}>
            <Icon size={12} aria-hidden="true" />
            {change.text}
        </span>
    );
}

export function CoinPriceCard({ network, card }) {
    return (
        <article className={styles.card} aria-label={`${card.pair} price card`}>
            <header className={styles.header}>
                <span className={styles.icon} aria-hidden="true">
                    <ChainIcon network={network} asset={card.asset} />
                </span>
                <span className={styles.identity}>
                    <strong className={styles.pair}>{card.pair}</strong>
                    <span className={styles.name}>{card.name}</span>
                </span>
            </header>

            {card.missingText ? (
                <p className={styles.missing}>{card.missingText}</p>
            ) : (
                <>
                    <div className={styles.priceRow}>
                        <strong className={styles.price}>{priceText(card.price)}</strong>
                        <span className={styles.fiat}>{card.fiat}</span>
                    </div>
                    {card.converted ? (
                        <div className={styles.changeLabel}>converted from USD</div>
                    ) : null}
                    <div className={styles.changes}>
                        <span className={styles.changeGroup}>
                            <ChangePill change={card.change24h} />
                            <span className={styles.changeLabel}>24 h</span>
                        </span>
                        <span className={styles.changeGroup}>
                            <ChangePill change={card.sinceStart} />
                            {card.sinceLabel ? (
                                <span className={styles.changeLabel}>{card.sinceLabel}</span>
                            ) : null}
                        </span>
                    </div>
                    <AreaChart
                        points={card.points}
                        tone={card.tone}
                        formatValue={priceText}
                        formatTime={dayLabel}
                        ariaLabel={`${card.pair}, daily, last 101 days`}
                    />
                    <div className={styles.range}>
                        <span>High <strong>{card.high}</strong></span>
                        <span>Low <strong>{card.low}</strong></span>
                    </div>
                    <div className={styles.window}>
                        <WindowPill>last 101 days, daily</WindowPill>
                    </div>
                </>
            )}
        </article>
    );
}

export function CoinPriceCards({ network, cards, error }) {
    if (error) return <p className={styles.error}>Prices unavailable right now.</p>;
    if (cards === null) return <PageState loading />;

    return (
        <div className={styles.grid}>
            {cards.map((card) => (
                <CoinPriceCard key={card.asset} network={network} card={card} />
            ))}
        </div>
    );
}
