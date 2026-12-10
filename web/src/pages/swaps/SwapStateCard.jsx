// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ListChecks } from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { date, int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import styles from './swapStateCard.module.css';

const colorToken = (name) => `var(--xc-${name})`;

function stateSegments(byState) {
    const segments = [
        {
            key: 'complete',
            label: 'complete',
            value: Number(byState.complete),
            color: 'var(--xc-success)',
        },
        {
            key: 'open',
            label: 'open',
            value: Number(byState.open) + Number(byState.cancelling) + Number(byState.expiring),
            color: colorToken('info'),
        },
        {
            key: 'cancelled',
            label: 'cancelled',
            value: Number(byState.cancelled),
            color: colorToken('warning'),
        },
        {
            key: 'expired',
            label: 'expired',
            value: Number(byState.expired),
            color: 'var(--xc-text-muted)',
        },
        {
            key: 'invalid',
            label: 'invalid',
            value: Number(byState.invalid),
            color: 'var(--xc-danger-fg)',
        },
    ];

    if (Number(byState.unknown) > 0) {
        segments.push({
            key: 'unknown',
            label: 'unknown',
            value: Number(byState.unknown),
            color: 'var(--xc-border-strong)',
        });
    }

    return segments;
}

function expiryLine(data) {
    if (Number(data.live) === 0) {
        return 'No swap is open, so nothing is expiring soon.';
    }

    const count = `${int(data.live)} open ${Number(data.live) === 1 ? 'swap' : 'swaps'}`;
    if (data.next_expiry === null) {
        return `${count}, none with an expiration ahead.`;
    }

    const { action_index: actionIndex, coin, expiration } = data.next_expiry;
    const chain = data.coins.length > 1 ? ` on ${CHAIN_LABELS[baseOf(coin)]}` : '';
    return (
        <>
            {count}. Next to expire: swap{' '}
            <a href={`/${coin}/action/${encodeURIComponent(actionIndex)}`}>{actionIndex}</a>
            {chain}, {date(expiration)}.
        </>
    );
}

export function SwapStateCard({ data }) {
    let content;

    if (data === null) {
        content = <p className={styles.status} aria-busy="true">Loading</p>;
    } else if (Number(data.total) === 0) {
        content = <p className={styles.status}>No swaps yet.</p>;
    } else {
        const segments = stateSegments(data.by_state);
        content = (
            <div className={styles.body}>
                <SegmentBar segments={segments} ariaLabel="Swaps by state" legend={false} />
                <ul className={styles.legend} aria-label="Swap states">
                    {segments.map((segment) => (
                        <li className={styles.legendItem} key={segment.key}>
                            <span
                                className={styles.swatch}
                                style={{ background: segment.color }}
                                aria-hidden="true"
                            />
                            <span>{segment.label}</span>
                            <strong className={styles.count}>{int(segment.value)}</strong>
                        </li>
                    ))}
                </ul>
                <p className={styles.status}>{expiryLine(data)}</p>
            </div>
        );
    }

    return (
        <LandingCard icon={ListChecks} title="Swaps by state" window="all time">
            {content}
        </LandingCard>
    );
}
