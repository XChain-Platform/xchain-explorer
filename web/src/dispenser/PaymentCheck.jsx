// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { RefreshCw } from 'lucide-react';

import styles from '../parts/parts.module.css';

export function RetryButton({ onRetry, children = 'Try again' }) {
    return (
        <button
            className={`${styles.viewButton} ${styles.linkButton}`}
            type="button"
            onClick={onRetry}
        >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{children}</span>
        </button>
    );
}

// Stands where payment details would be until every read behind them has answered, and again
// once the last answers are `stale`.
export function PaymentCheck({
    loading, stale = false, subject, className, actionsClass, onRetry, children,
}) {
    if (loading) return <p className={className}>Loading {subject}…</p>;
    return (
        <>
            <p className={className} role="status">
                {stale
                    ? 'The last check is more than three minutes old. Check again before you pay.'
                    : `Could not load ${subject}. Do not pay before this page shows how.`}
            </p>
            <div className={actionsClass}>
                <RetryButton onRetry={onRetry}>{stale ? 'Check again' : undefined}</RetryButton>
                {children}
            </div>
        </>
    );
}
