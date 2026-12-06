// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Anchor } from 'lucide-react';
import { NETWORK_LABELS } from '../../api/networks.js';
import { formatTime, int } from '../../parts/format.js';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import styles from './anchorStrip.module.css';

function batchesOf(entry) {
    const batches = entry?.body?.batches;
    const total = Number(batches?.total);
    if (entry?.error || batches?.total == null || !Number.isFinite(total)) return null;
    return { total, newest: batches.newest ?? null };
}

function newestOf(entries) {
    return entries.reduce((newest, entry) => {
        const candidate = batchesOf(entry)?.newest;
        const time = Number(candidate?.time);
        if (!candidate || !Number.isFinite(time)) return newest;
        if (newest && Number(newest.batch.time) >= time) return newest;
        return { batch: candidate, coin: entry.coin };
    }, null);
}

function Window({ batch, coin = null }) {
    const first = Number(batch.first_round);
    const last = Number(batch.last_round);
    const single = first === last;

    return (
        <span className={styles.window}>
            <span className={styles.muted}>{single ? 'newest round ' : 'newest rounds '}</span>
            <b>
                {single
                    ? int(batch.first_round)
                    : `${int(batch.first_round)} to ${int(batch.last_round)}`}
            </b>
            {coin ? <><span className={styles.muted}> on </span>{coin}</> : null}
        </span>
    );
}

function ChainList({ entries }) {
    return (
        <span className={styles.chains}>
            {entries.map((entry, index) => {
                const batches = batchesOf(entry);
                return (
                    <span key={entry.coin}>
                        {index > 0 ? ', ' : ''}
                        {entry.coin}{' '}
                        {batches
                            ? <b>{int(batches.total)}</b>
                            : <span className={styles.muted}>unavailable</span>}
                    </span>
                );
            })}
        </span>
    );
}

export function AnchorStrip({ network, coin, stats, now }) {
    const entries = Array.isArray(stats) ? stats : [];
    const selected = coin ? entries.find((entry) => entry.coin === coin) : null;
    const selectedBatches = coin ? batchesOf(selected) : null;

    if (coin && !selectedBatches) {
        return <div className={styles.strip}>Batch count unavailable right now.</div>;
    }

    const loaded = entries.map(batchesOf).filter(Boolean);
    const total = coin
        ? selectedBatches.total
        : loaded.reduce((sum, batches) => sum + batches.total, 0);
    const newest = total === 0
        ? null
        : coin
            ? (selectedBatches.newest ? { batch: selectedBatches.newest, coin: null } : null)
            : newestOf(entries);
    const chainEntries = coin
        ? entries.filter((entry) => entry.coin !== coin)
        : entries;
    const headlineTarget = coin || NETWORK_LABELS[network] || network;

    return (
        <div className={styles.strip}>
            <Anchor size={16} aria-hidden="true" />
            <span className={styles.headline}>
                <b>{int(total)}</b>{' '}
                <span className={styles.muted}>batches anchored on </span>
                {headlineTarget}
            </span>
            {newest ? <Window batch={newest.batch} coin={newest.coin} /> : null}
            {newest
                ? <b className={styles.age}>{formatTime(newest.batch.time, 'relative', now)}</b>
                : null}
            <ChainList entries={chainEntries} />
            <WindowPill>all time</WindowPill>
        </div>
    );
}
