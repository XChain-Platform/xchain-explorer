// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from './cautions.module.css';

const ONE_COLUMN = 3;

// Lists what can turn a payment into nothing. It stands before the payment box in the
// document, so it is read first on a phone too.
export function Cautions({ texts }) {
    if (texts.length === 0) return null;
    return (
        <div className={`${styles.cautions} ${texts.length > ONE_COLUMN ? styles.many : ''}`.trim()}>
            {texts.map((text) => <p className={styles.caution} key={text}>{text}</p>)}
        </div>
    );
}
