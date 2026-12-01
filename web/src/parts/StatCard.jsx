// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Card } from './Card.jsx';
import styles from './parts.module.css';

export function StatCard({ label, value, sub = null, className = '' }) {
    return (
        <Card className={`${styles.statCard} ${className}`.trim()}>
            <div className={styles.statLabel}>{label}</div>
            <div className={styles.statValue}>{value}</div>
            {sub !== null && sub !== '' ? <div className={styles.statSub}>{sub}</div> : null}
        </Card>
    );
}
