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
import { PageLink } from '../../links/FieldLink.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './marketPairList.module.css';

function pairHref({ coin, tick1, tick2 }) {
    return `/${encodeURIComponent(coin)}/market/${encodeURIComponent(tick1)}/${encodeURIComponent(tick2)}`;
}

export function MarketPairList({ rows, emptyText }) {
    if (!Array.isArray(rows) || rows.length === 0) {
        return <p className={styles.empty}>{emptyText}</p>;
    }

    return (
        <ol className={styles.list}>
            {rows.map(({
                key,
                coin,
                tick1,
                tick2,
                sub,
                value = null,
                unit = null,
                note = null,
                tone = null,
            }) => {
                const toneClass = tone === 'up' || tone === 'down' ? styles[tone] : '';
                return (
                    <li className={styles.item} key={key}>
                        <span className={styles.identity}>
                            <span className={styles.pair}>
                                <ChainBadge descriptor={chainDescriptor(coin)} size="sm" />
                                <a className={styles.link} href={pairHref({ coin, tick1, tick2 })}>
                                    {tick1}/{tick2}
                                </a>
                            </span>
                            <span className={styles.sub}>{sub}</span>
                        </span>
                        {value !== null ? (
                            <span className={`${styles.figure} ${toneClass}`.trim()}>
                                {value}
                                {unit !== null ? (
                                    <span className={styles.unit}>
                                        <PageLink kind="token" value={unit} coin={coin}>{unit}</PageLink>
                                    </span>
                                ) : null}
                            </span>
                        ) : (
                            <span className={styles.note}>{note}</span>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}
