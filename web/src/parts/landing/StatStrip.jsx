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
import styles from './statStrip.module.css';

const { Clock } = Lucide;

function StatItem({ item: { icon: Icon, value, label, window = null } }) {
    return (
        <span className={styles.item}>
            <Icon size={16} aria-hidden="true" />
            <strong className={styles.value}>{value}</strong>
            <span className={styles.label}>{label}</span>
            {window !== null ? (
                <span className={styles.window}>
                    <Clock size={12} aria-hidden="true" />
                    {window}
                </span>
            ) : null}
        </span>
    );
}

function ChainItem({ chain }) {
    return (
        <span className={styles.chain}>
            <span className={styles.chainBadge}>
                <ChainBadge descriptor={chainDescriptor(chain.coin)} />
            </span>
            <span className={styles.label}>{CHAIN_LABELS[baseOf(chain.coin)]}</span>
            <strong className={styles.value}>{chain.value}</strong>
        </span>
    );
}

function StatStrip({
    items,
    chains = [],
    note = null,
    loading = false,
    ariaLabel,
}) {
    return (
        <Card className={styles.card}>
            <div className={styles.strip} role="group" aria-label={ariaLabel}>
                {loading ? (
                    <span className={styles.loading} aria-busy="true">Loading</span>
                ) : (
                    <>
                        {items.map((item) => <StatItem item={item} key={item.key} />)}
                        {chains.map((chain, index) => (
                            <ChainItem chain={chain} key={`${chain.coin}-${index}`} />
                        ))}
                        {note !== null ? <span className={styles.note}>{note}</span> : null}
                    </>
                )}
            </div>
        </Card>
    );
}

export { StatStrip };
