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
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { int } from '../format.js';
import styles from './chainSplit.module.css';

function displayValue(value) {
    return typeof value === 'number' ? int(value) : value;
}

export function ChainSplit({ items, names = false, label = null, pill = false }) {
    if (!items?.length) return null;

    return (
        <div
            className={`${styles.row} ${pill ? styles.pillRow : ''}`.trim()}
            role="group"
            aria-label={label ?? undefined}
        >
            {items.map(({ coin, value, href }, index) => {
                const name = CHAIN_LABELS[baseOf(coin)];
                const shownValue = displayValue(value);
                const linked = href !== undefined && href !== null;
                const Item = linked ? 'a' : 'span';
                return (
                    <Item
                        className={`${styles.item} ${pill ? styles.pill : ''} ${
                            linked ? styles.link : ''
                        }`.trim()}
                        role={linked ? undefined : 'group'}
                        aria-label={`${name} ${shownValue}`}
                        data-bubble={pill ? '' : undefined}
                        href={href}
                        key={`${coin}-${index}`}
                    >
                        <span className={styles.badge}>
                            <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
                        </span>
                        {names ? <span className={styles.name}>{name}</span> : null}
                        <strong className={styles.value}>{shownValue}</strong>
                    </Item>
                );
            })}
        </div>
    );
}
