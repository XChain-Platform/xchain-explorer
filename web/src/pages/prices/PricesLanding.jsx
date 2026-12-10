// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { Anchor, Link2 } from 'lucide-react';
import { formatTime, int } from '../../parts/format.js';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import { OptionSwitch } from '../../parts/landing/OptionSwitch.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { usePreference } from '../../shell/preferences.js';
import { AnchorStrip } from './AnchorStrip.jsx';
import { CoinPriceCards } from './CoinPriceCards.jsx';
import { TokenFeeds } from './TokenFeeds.jsx';
import styles from './pricesLanding.module.css';

function isCounting(body, section) {
    return body == null
        || body[section] == null
        || (Array.isArray(body.counting) && body.counting.includes(section));
}

function CountingFeeds() {
    return (
        <section className={styles.countingSection} aria-labelledby="token-price-feeds-heading">
            <div className={styles.countingHeading}>
                <h2 id="token-price-feeds-heading">
                    <Link2 size={16} aria-hidden="true" />
                    <span>Token price feeds</span>
                </h2>
                <WindowPill>all time</WindowPill>
            </div>
            <p>Still counting</p>
        </section>
    );
}

function CountingAnchors() {
    return (
        <div className={styles.countingStrip}>
            <Anchor size={16} aria-hidden="true" />
            <span>Still counting</span>
            <WindowPill>all time</WindowPill>
        </div>
    );
}

export function PricesBody({ data, error, network, coin }) {
    const preferredFiat = usePreference('fiat');
    const [selection, setSelection] = useState({ data: null, fiat: null });
    const [cardState, setCardState] = useState({
        data: null,
        fiat: null,
        cards: null,
        error: null,
    });

    const fiats = data?.round?.fiats ?? [];
    const initialFiat = fiats.includes(preferredFiat) ? preferredFiat : 'USD';
    const fiat = selection.data === data && fiats.includes(selection.fiat)
        ? selection.fiat
        : initialFiat;

    useEffect(() => {
        if (!data?.round) return undefined;

        let active = true;
        setCardState({ data, fiat, cards: null, error: null });
        Promise.resolve()
            .then(() => data.loadFiat(fiat))
            .then((result) => {
                if (!active) return;
                setCardState({
                    data,
                    fiat,
                    cards: result.cards,
                    error: result.error ?? null,
                });
            }, (reason) => {
                if (active) {
                    setCardState({ data, fiat, cards: null, error: reason });
                }
            });
        return () => { active = false; };
    }, [data, fiat]);

    if (data === null) return <PageState loading error={error} />;

    const now = data.now ?? Math.floor(Date.now() / 1000);
    const currentCards = cardState.data === data && cardState.fiat === fiat
        ? cardState
        : { cards: null, error: null };
    const feedsCounting = isCounting(data.feeds?.body, 'feeds');
    const anchorsCounting = !Array.isArray(data.stats)
        || data.stats.length === 0
        || data.stats.some(({ body, error: statsError }) => (
            statsError != null || isCounting(body, 'batches')
        ));

    return (
        <div className={styles.body}>
            {data.round ? (
                <>
                    <div className={styles.controls}>
                        <div className={styles.fiatControl}>
                            <span className={styles.label}>Fiat currency</span>
                            <OptionSwitch
                                label="Fiat currency"
                                options={fiats.map((value) => ({ value, label: value }))}
                                value={fiat}
                                onChange={(value) => setSelection({ data, fiat: value })}
                            />
                        </div>
                        <div className={styles.round}>
                            <span>
                                Round {int(data.round.round)}, {' '}
                                {formatTime(data.round.time, 'relative', now)}
                            </span>
                            <WindowPill>latest round</WindowPill>
                        </div>
                    </div>
                    <CoinPriceCards
                        network={network}
                        cards={currentCards.cards}
                        error={currentCards.error}
                    />
                </>
            ) : (
                <p className={styles.unavailable}>Oracle prices unavailable right now.</p>
            )}
            {feedsCounting ? (
                <CountingFeeds />
            ) : (
                <TokenFeeds network={network} feeds={data.feeds} now={now} />
            )}
            {anchorsCounting ? (
                <CountingAnchors />
            ) : (
                <AnchorStrip
                    network={network}
                    coin={coin}
                    stats={data.stats}
                    now={now}
                />
            )}
        </div>
    );
}
