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

export function Card({ title = null, titleAs: Title = 'h2', children, className = '', as: Element = 'section' }) {
    return (
        <Element className={`${styles.card} ${className}`.trim()}>
            {title !== null && title !== '' ? <Title className={styles.cardTitle}>{title}</Title> : null}
            {children}
        </Element>
    );
}
