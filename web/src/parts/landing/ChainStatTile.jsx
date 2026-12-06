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
import * as Lucide from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { Card } from '../Card.jsx';
import styles from './chainStatTile.module.css';

function toneClass(tone) {
    if (tone === 'success') return styles.success;
    if (tone === 'warning') return styles.warning;
    return '';
}

function ChainStatTile({
    icon: Icon,
    label,
    value = null,
    unit = null,
    children = null,
    description = null,
    lines = [],
    window = null,
    loading = false,
    className = '',
}) {
    return (
        <Card className={`${styles.tile} ${className}`.trim()}>
            <div className={styles.label}>
                <Icon size={14} aria-hidden="true" />
                <span>{label}</span>
            </div>
            {value !== null ? (
                <div className={styles.figure}>
                    <div className={styles.value}>{value}</div>
                    {unit !== null ? <span className={styles.unit}>{unit}</span> : null}
                </div>
            ) : null}
            {children}
            {!loading && description !== null ? (
                <p className={styles.description}>{description}</p>
            ) : null}
            {loading ? (
                <p className={styles.loading} aria-busy="true">Loading</p>
            ) : null}
            {!loading && lines.length > 0 ? (
                <ul className={styles.lines}>
                    {lines.map((line, index) => (
                        <li className={styles.line} key={`${line.coin}-${index}`}>
                            <span className={styles.chain}>
                                <span className={styles.chainBadge}>
                                    <ChainBadge descriptor={chainDescriptor(line.coin)} />
                                </span>
                                <span>{CHAIN_LABELS[baseOf(line.coin)]}</span>
                            </span>
                            <span className={styles.lineDetail}>
                                <strong className={`${styles.lineValue} ${toneClass(line.tone)}`.trim()}>
                                    {line.value}
                                </strong>
                                {line.note !== null ? (
                                    <span className={styles.note}>{line.note}</span>
                                ) : null}
                            </span>
                        </li>
                    ))}
                </ul>
            ) : null}
            {window !== null ? (
                <div className={styles.window}>
                    <Lucide.Clock size={12} aria-hidden="true" />
                    <span>{window}</span>
                </div>
            ) : null}
        </Card>
    );
}

export { ChainStatTile };
