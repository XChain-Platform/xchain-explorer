// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import styles from './recordsByTypeCard.module.css';

const {
    Boxes,
    CircleCheck,
    FolderOpen,
    Layers,
    Link,
    ListOrdered,
    Package,
    RefreshCw,
    Send,
    Sparkles,
    Tag,
    Zap,
} = Lucide;

const NOTE = 'Detail rows per type from network totals. One SEND action with many outputs adds '
    + 'many send records, so these do not sum to the action count.';

const ICONS = Object.freeze({
    sends: Send,
    prices: Tag,
    anchor_actions: CircleCheck,
    mints: Sparkles,
    issues: Link,
    dispenses: Zap,
    orders: ListOrdered,
    lists: Layers,
    dispensers: Package,
    batches: Boxes,
    swaps: RefreshCw,
    files: FolderOpen,
});

export function RecordsByTypeCard({ records }) {
    let content;

    if (records === null) {
        content = <p className={styles.empty}>Unavailable right now</p>;
    } else if (records.length === 0) {
        content = <p className={styles.empty}>No records yet</p>;
    } else {
        content = (
            <ul className={styles.grid} aria-label="Record totals by type">
                {records.map((record) => {
                    const Icon = ICONS[record.key] ?? Layers;
                    return (
                        <li className={styles.record} key={record.key}>
                            <Icon className={styles.icon} size={16} aria-hidden="true" />
                            <span className={styles.label}>{record.label}</span>
                            <strong className={styles.count}>{int(record.count)}</strong>
                        </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <LandingCard
            icon={Layers}
            title="Records by type"
            window="all time"
        >
            {content}
            <p className={styles.note}>{NOTE}</p>
        </LandingCard>
    );
}
