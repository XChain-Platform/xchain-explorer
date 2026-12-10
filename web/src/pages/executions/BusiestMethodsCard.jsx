// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Flame, Info } from 'lucide-react';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { leaderBarPercent } from '../../parts/landing/Leaderboard.jsx';
import styles from './busiestMethodsCard.module.css';

function constructorNote(constructorCalls) {
    if (!(constructorCalls > 0)) return null;
    const label = constructorCalls === 1 ? 'constructor call' : 'constructor calls';

    return (
        <span className={styles.note}>
            <Info size={12} aria-hidden="true" />
            <span>
                Not counted: {int(constructorCalls)} {label} made at deploy time.
            </span>
        </span>
    );
}

export function BusiestMethodsCard({ methods }) {
    const rows = methods?.rows ?? [];
    const leaderCount = rows[0]?.count;

    return (
        <LandingCard
            icon={Flame}
            title="Busiest methods"
            window="all time"
            note={constructorNote(methods?.constructorCalls)}
        >
            {methods === null ? (
                <p className={styles.status}>Unavailable right now</p>
            ) : rows.length === 0 ? (
                <p className={styles.status}>No contract methods called yet</p>
            ) : (
                <ol className={styles.methods}>
                    {rows.map((row) => (
                        <li className={styles.method} key={`${row.rank}-${row.method}`}>
                            <span className={styles.rank}>{row.rank}</span>
                            <span className={styles.name} title={row.method}>{row.method}</span>
                            <strong className={styles.count}>{int(row.count)}</strong>
                            <span className={styles.track} aria-hidden="true">
                                <span
                                    className={styles.fill}
                                    style={{ width: `${leaderBarPercent(row.count, leaderCount)}%` }}
                                />
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </LandingCard>
    );
}
