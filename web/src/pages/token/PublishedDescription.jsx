// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'react';
import partStyles from '../../parts/parts.module.css';
import { descriptionStart } from './publishedInfo.js';
import styles from './publishedInfo.module.css';

// Foreign text of any length: a long one shows its beginning until the visitor asks for all of it.
export function PublishedDescription({ text, className }) {
    const [all, setAll] = useState(false);
    const ref = useRef(null);
    const start = descriptionStart(text);
    // The button leaves with the click, so the keyboard goes on from the text.
    useEffect(() => {
        if (all) ref.current.focus({ preventScroll: true });
    }, [all]);
    return (
        <>
            <p ref={ref} className={className} tabIndex={all ? -1 : undefined}>{all ? text : start}</p>
            {!all && start.length < text.length ? (
                <button
                    type="button"
                    className={`${partStyles.viewButton} ${styles.showAll}`}
                    onClick={() => setAll(true)}
                >
                    Show all
                </button>
            ) : null}
        </>
    );
}
