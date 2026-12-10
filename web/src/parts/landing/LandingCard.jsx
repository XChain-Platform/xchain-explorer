// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Clock3 as Clock } from 'lucide-react';
import { Card } from '../Card.jsx';
import styles from './landingCard.module.css';

export function WindowPill({ children }) {
    return (
        <span className={styles.window}>
            <Clock size={12} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

export function LandingCard({
    icon: Icon,
    title,
    window = null,
    note = null,
    tone = 'plain',
    children,
    className = '',
}) {
    const cardClassName = [
        styles.card,
        tone === 'hero' ? styles.hero : '',
        className,
    ].filter(Boolean).join(' ');

    return (
        <Card className={cardClassName}>
            <div className={styles.header}>
                <h3 className={styles.title}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{title}</span>
                </h3>
                {window !== null ? <WindowPill>{window}</WindowPill> : null}
            </div>
            <div className={styles.content}>{children}</div>
            {note !== null ? <p className={styles.note}>{note}</p> : null}
        </Card>
    );
}

export function BigFigure({ value, label }) {
    return (
        <div className={styles.bigFigure}>
            <strong className={styles.figureValue}>{value}</strong>
            <span className={styles.figureLabel}>{label}</span>
        </div>
    );
}
