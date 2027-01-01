// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from './parts.module.css';

export function LinkButton({ href, icon: Icon = null, label, primary = false, children }) {
    const className = [
        styles.viewButton, styles.linkButton, primary ? styles.primaryButton : '',
    ].filter(Boolean).join(' ');
    return (
        <a className={className} href={href} aria-label={label}>
            {Icon ? <Icon size={15} aria-hidden="true" /> : null}
            <span>{children}</span>
        </a>
    );
}

export function LinkButtons({ children }) {
    return <div className={styles.linkButtons}>{children}</div>;
}
