// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    CircleDot,
    Handshake,
    ListChecks,
    Repeat2,
    Trophy,
} from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { StatStrip } from '../../parts/landing/StatStrip.jsx';
import { LatestMatchCard } from './LatestMatchCard.jsx';
import { SwapPairsCard } from './SwapPairsCard.jsx';
import { SwapStateCard } from './SwapStateCard.jsx';
import { loadSwapsLanding } from './swapsLandingData.js';
import styles from './swapsLanding.module.css';

const COUNTING = 'Still counting';

function sectionCounting(data, section) {
    return Array.isArray(data?.counting) && data.counting.includes(section);
}

function CountingCard({ icon, title, window = 'all time' }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <p className={styles.status}>{COUNTING}</p>
        </LandingCard>
    );
}

function SwapsBody({ data, error, coins }) {
    if (error || data?.merged === null) {
        return <p className={styles.unavailable}>Swap figures are unavailable right now.</p>;
    }

    const merged = data?.merged ?? null;
    const loading = data === null;
    const swapsCounting = sectionCounting(merged, 'swaps');
    const matchesCounting = sectionCounting(merged, 'matches');
    const pairsCounting = sectionCounting(merged, 'top_pairs');
    const items = merged === null ? [] : [
        {
            key: 'swaps',
            icon: Repeat2,
            value: swapsCounting ? COUNTING : int(merged.total),
            label: 'swaps',
            window: 'all time',
        },
        {
            key: 'open',
            icon: CircleDot,
            value: swapsCounting ? COUNTING : int(merged.live),
            label: 'open now',
            window: 'now',
        },
        {
            key: 'matches',
            icon: Handshake,
            value: matchesCounting ? COUNTING : int(merged.matches_total),
            label: 'matches',
            window: 'all time',
        },
    ];
    const chains = merged !== null && coins.length > 1
        ? merged.coins
            .filter((coin) => !merged.failed.includes(coin))
            .map((coin) => ({
                coin,
                value: swapsCounting ? COUNTING : int(merged.counts[coin]),
            }))
        : [];
    const failedNames = merged?.failed.map((coin) => CHAIN_LABELS[baseOf(coin)] ?? coin) ?? [];
    const note = failedNames.length > 0 ? `${failedNames.join(' and ')} did not answer.` : null;

    return (
        <div className={styles.body}>
            <StatStrip
                ariaLabel="Swap totals"
                items={items}
                chains={chains}
                note={note}
                loading={loading}
            />
            <div className={styles.cards}>
                {swapsCounting ? (
                    <CountingCard icon={ListChecks} title="Swaps by state" />
                ) : <SwapStateCard data={merged} />}
                {matchesCounting ? (
                    <CountingCard icon={Handshake} title="Latest match" window={null} />
                ) : <LatestMatchCard data={merged} />}
                {pairsCounting ? (
                    <CountingCard icon={Trophy} title="Most swapped pairs" />
                ) : <SwapPairsCard data={merged} max={3} />}
            </div>
        </div>
    );
}

function listSub({ coins, data }) {
    const everyChain = coins.length > 1 ? ', every chain' : '';
    const complete = data !== null
        && data.merged !== null
        && data.chains.every(({ error }) => error === null)
        && typeof data.merged.total === 'number';
    if (!complete) return `Newest first${everyChain}`;
    return `${data.merged.total.toLocaleString('en-US')} swaps, newest first${everyChain}`;
}

export const swapsLanding = Object.freeze({
    load: ({ client, coins }) => loadSwapsLanding({ client, coins }),
    Body: SwapsBody,
    listTitle: 'All swaps',
    listSub,
});
