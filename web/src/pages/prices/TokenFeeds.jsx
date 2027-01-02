// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Link2 } from 'lucide-react';
import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { NETWORK_COINS, baseOf } from '../../api/networks.js';
import { PageLink } from '../../links/FieldLink.jsx';
import { addressHref } from '../../lists/addressHref.js';
import { amt, formatTime, short } from '../../parts/format.js';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import styles from './tokenFeeds.module.css';

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});
const HEADING_ID = 'token-price-feeds-heading';

function networkCoin(network, base) {
    return NETWORK_COINS[network]?.find((coin) => baseOf(coin) === base);
}

function FeedIcon({ coin, tick }) {
    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }

    return (
        <img
            className={styles.icon}
            src={tokenIconUrl(coin, tick) ?? DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width="28"
            height="28"
            loading="lazy"
            decoding="async"
        />
    );
}

function FeedCard({ feed, network, now }) {
    const feedCoin = networkCoin(network, feed.coin);
    const sourceCoin = networkCoin(network, feed.source_chain);
    const updateNoun = Number(feed.updates) === 1 ? 'update' : 'updates';
    const pending = Number(feed.effective_at) > Number(now);

    return (
        <article className={styles.card}>
            <div className={styles.identity}>
                <FeedIcon coin={feedCoin} tick={feed.tick} />
                <div className={styles.identityText}>
                    <h3>
                        <PageLink kind="token" value={feed.tick} coin={feedCoin}>{feed.tick}</PageLink>/{feed.fiat}
                    </h3>
                    <span>published on {feed.source_chain}</span>
                </div>
            </div>
            <div className={styles.value}>{amt(feed.value)} {feed.fiat}</div>
            <p className={styles.details}>
                {feed.updates} {updateNoun}, last {formatTime(feed.block_time, 'relative', now)}, by{' '}
                <a
                    className={styles.address}
                    href={addressHref(feed.source_address, sourceCoin)}
                    title={feed.source_address}
                >
                    {short(feed.source_address, 6, 6)}
                </a>
                {pending ? ', not yet in effect' : null}
            </p>
        </article>
    );
}

export function TokenFeeds({
    network,
    feeds,
    now = Math.floor(Date.now() / 1000),
}) {
    const body = feeds?.body;
    const rows = Array.isArray(body?.feeds) ? body.feeds : [];
    const unavailable = !feeds || !body || body.oracle_available === false;
    const showAll = Number(body?.feeds_total) > rows.length;

    return (
        <section className={styles.section} aria-labelledby={HEADING_ID}>
            <div className={styles.headingRow}>
                <h2 id={HEADING_ID}>
                    <Link2 size={16} aria-hidden="true" />
                    <span>Token price feeds</span>
                </h2>
                <WindowPill>all time</WindowPill>
            </div>
            {unavailable ? (
                <p className={styles.state}>Token price feeds unavailable right now.</p>
            ) : rows.length === 0 ? (
                <p className={styles.state}>No token price feeds published yet.</p>
            ) : (
                <>
                    <div className={styles.grid}>
                        {rows.map((feed) => (
                            <FeedCard
                                key={`${feed.coin}:${feed.tick}:${feed.fiat}:${feed.source_address}`}
                                feed={feed}
                                network={network}
                                now={now}
                            />
                        ))}
                    </div>
                    {showAll ? (
                        <a
                            className={styles.allLink}
                            href={`/${encodeURIComponent(feeds.coin)}/oracle_prices`}
                        >
                            See all {body.updates} oracle price updates
                        </a>
                    ) : null}
                </>
            )}
        </section>
    );
}
