// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import styles from './parts.module.css';

export function Panel({
    headLeft = null,
    headRight = null,
    left = null,
    right = null,
    children,
    className = '',
    id,
    labelledBy,
    hidden = false,
}) {
    const leftHead = headLeft ?? left;
    const rightHead = headRight ?? right;
    return (
        <section
            id={id}
            role="tabpanel"
            aria-labelledby={labelledBy}
            hidden={hidden}
            className={`${styles.panel} ${className}`.trim()}
        >
            {leftHead !== null || rightHead !== null ? (
                <div className={styles.panelHead}>
                    <span>{leftHead}</span>
                    <span>{rightHead}</span>
                </div>
            ) : null}
            {children}
        </section>
    );
}
