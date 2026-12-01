// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { Skeleton } from '@xchain-wallet/core/ui/Skeleton.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';
import styles from './shell.module.css';

function errorStatus(value) {
    return value?.error?.status ?? value?.status;
}

function retrySeconds(value) {
    const error = value?.error || value;
    const seconds = Number(
        error?.retryAfterSeconds
        ?? error?.retryAfter
        ?? error?.body?.retry_after
        ?? error?.body?.retryAfter,
    );
    return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
}

export function LoadingState({ rows = 4 }) {
    return (
        <section className={styles.loadingState} aria-label="Loading page">
            <Skeleton shape="title" width="40%" ariaLabel="Loading" />
            <Skeleton.List rows={rows} avatar={false} />
        </section>
    );
}

export function ChainErrors({ errors = [] }) {
    if (!errors.length) return null;
    return (
        <ul className={styles.chainErrors} aria-label="Unavailable chains">
            {errors.map(({ coin, error }, index) => (
                <li key={`${coin || 'chain'}:${index}`}>
                    <strong>{coin || 'Chain'}</strong> unavailable
                    {error?.message ? <span className={styles.visuallyHidden}>: {error.message}</span> : null}
                </li>
            ))}
        </ul>
    );
}

export function RateLimitCountdown({ seconds, onRetry }) {
    const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil(seconds)));

    useEffect(() => {
        setRemaining(Math.max(0, Math.ceil(seconds)));
    }, [seconds]);

    useEffect(() => {
        if (remaining <= 0) return undefined;
        const timer = setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
        return () => clearTimeout(timer);
    }, [remaining]);

    return (
        <StatusMessage
            variant="warning"
            title="Rate limit reached"
            action={remaining === 0 && onRetry ? { label: 'Try again', onAction: onRetry } : undefined}
        >
            {remaining > 0
                ? `Try again in ${remaining} second${remaining === 1 ? '' : 's'}.`
                : 'You can try again now.'}
        </StatusMessage>
    );
}

export function PageState({
    loading = false,
    notFound = false,
    error = null,
    errors = [],
    rateLimitSeconds = null,
    onRetry,
    skeletonRows = 4,
    children,
}) {
    const allErrors = error ? [{ error }, ...errors] : errors;
    const limited = allErrors.find((item) => errorStatus(item) === 429);
    const unavailable = errors.filter((item) => errorStatus(item) !== 429);
    const missing = notFound || errorStatus(error) === 404;

    if (loading) return <LoadingState rows={skeletonRows} />;
    if (missing) {
        return (
            <EmptyState
                title="Page not found"
                body="The requested record does not exist on this chain."
                titleAs="h1"
            />
        );
    }
    if (rateLimitSeconds !== null || limited) {
        return (
            <RateLimitCountdown
                seconds={rateLimitSeconds ?? retrySeconds(limited)}
                onRetry={onRetry}
            />
        );
    }
    if (error) {
        return (
            <StatusMessage variant="error" title="Could not load this page" action={
                onRetry ? { label: 'Try again', onAction: onRetry } : undefined
            }>
                {error.message || 'The explorer request failed.'}
            </StatusMessage>
        );
    }

    return (
        <>
            <ChainErrors errors={unavailable} />
            {children}
        </>
    );
}
