// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './eventTimeline.module.css';

function EventTimeline({ items, ariaLabel }) {
    if (items.length === 0) return null;

    return (
        <ol className={styles.timeline} aria-label={ariaLabel}>
            {items.map(({ key, icon: Icon, body, sub = null, aside = null }) => (
                <li className={styles.item} key={key}>
                    <span className={styles.badge}>
                        <Icon size={14} aria-hidden="true" />
                    </span>
                    <span className={styles.content}>
                        <span className={styles.body}>{body}</span>
                        {sub === null ? null : <span className={styles.sub}>{sub}</span>}
                    </span>
                    {aside === null ? null : <span className={styles.aside}>{aside}</span>}
                </li>
            ))}
        </ol>
    );
}

export { EventTimeline };
