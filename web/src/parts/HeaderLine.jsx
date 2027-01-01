// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Tag } from './Tag.jsx';
import styles from './parts.module.css';

export function HeaderLine({
    mark = null,
    title,
    titleAs: Title = 'h1',
    tags = [],
    sub = null,
    subtitle = null,
    actions = [],
    className = '',
}) {
    const detail = sub ?? subtitle;
    return (
        <header className={`${styles.headerLine} ${className}`.trim()}>
            {mark}
            <div className={styles.headerText}>
                <Title className={styles.headerTitle}>
                    {tags.length ? <>{title}{tags.map((tag, index) => (
                        typeof tag === 'string'
                            ? <Tag key={`${tag}-${index}`}>{tag}</Tag>
                            : tag
                    ))}</> : title}
                </Title>
                {detail !== null && detail !== '' ? (
                    <div className={styles.headerSub}>{detail}</div>
                ) : null}
            </div>
            {actions.length ? (
                <div className={styles.headerActions}>
                    {actions.map((action, index) => (
                        <span className={styles.headerAction} key={action?.key ?? index}>
                            {action}
                        </span>
                    ))}
                </div>
            ) : null}
        </header>
    );
}
