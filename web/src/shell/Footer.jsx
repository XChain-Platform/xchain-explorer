// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { NETWORK_LABELS } from '../api/networks.js';
import styles from './layout.module.css';

export function Footer({ network }) {
    const label = NETWORK_LABELS[network] || network;
    return (
        <footer className={styles.footer}>
            <div className={styles.container}>
                XChain Explorer. Bitcoin, Dogecoin and Litecoin on one {label} view.
            </div>
        </footer>
    );
}
