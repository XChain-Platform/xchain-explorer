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
import { CheckCircle2 } from 'lucide-react';
import endpoints from '../../api/endpoints.json';
import { Card } from '../../parts/Card.jsx';
import styles from './apiStart.module.css';

const SDK_CHECKS = Object.freeze([
    'Retries with backoff on 429, 502, 503 and 504',
    'Live events: onBlock(), onAction(), onAddress()',
    'Builds, signs and broadcasts actions with submitAction()',
    'TypeScript definitions and a browser bundle',
]);

const PREVIEW_LINES = 12;

function tokenPath(coin) {
    return endpoints.token
        .replace('{COIN}', String(coin))
        .replace('{QUERY}', 'XCHAIN');
}

function answerPreview(answer) {
    const lines = JSON.stringify(answer, null, 2).split('\n');
    if (lines.length <= PREVIEW_LINES + 1) return lines.join('\n');
    const firstLines = lines.slice(0, PREVIEW_LINES);
    const shownFields = firstLines.filter((line) => /^  "[^"]+":/.test(line)).length;
    const remainingFields = Math.max(Object.keys(answer).length - shownFields, 0);
    return [
        ...firstLines,
        `  // ${remainingFields} more fields`,
        lines.at(-1),
    ].join('\n');
}

function errorText(error) {
    if (error instanceof Error) return error.message;
    return String(error);
}

function SdkCard({ origin }) {
    const sample = `const { XChainSDK } = require('@dankest-llc/xchain-sdk');

const sdk = new XChainSDK({
    network: 'bitcoin-testnet',
    explorerUrl: '${origin}'
});

const token = await sdk.getToken('XCHAIN');
token.info.tick_id;     // 1
token.supply.current;   // '3053378.70696070'`;

    return (
        <Card className={styles.card}>
            <div className={styles.titleRow}>
                <h2>Use the XChain SDK</h2>
                <span className={`${styles.badge} ${styles.successBadge}`}>
                    <CheckCircle2 size={12} aria-hidden="true" />
                    Recommended
                </span>
            </div>
            <p className={styles.description}>
                One npm package with typed query methods, live events with reconnect, and
                transaction building.
            </p>
            <pre className={styles.codeBox}>npm install @dankest-llc/xchain-sdk</pre>
            <pre className={styles.codeBox}>{sample}</pre>
            <div className={styles.checks}>
                {SDK_CHECKS.map((line) => (
                    <span className={styles.check} key={line}>
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{line}</span>
                    </span>
                ))}
            </div>
        </Card>
    );
}

function RestCard({ answer, error, origin, path }) {
    return (
        <Card className={styles.card}>
            <div className={styles.titleRow}>
                <h2>Call the REST API directly</h2>
                <span className={`${styles.badge} ${styles.outlineBadge}`}>Any language</span>
            </div>
            <p className={styles.description}>
                Send a GET request, read JSON back. The chain is the first part of the path.
            </p>
            <pre className={`${styles.codeBox} ${styles.wrap}`}>curl {origin}{path}</pre>
            {answer ? (
                <div className={styles.answerStatus}>
                    <span className={`${styles.badge} ${styles.successBadge}`}>200 OK</span>
                    <span>live answer, {answer.runtime}</span>
                </div>
            ) : null}
            <pre
                className={`${styles.codeBox} ${styles.answerBox}`}
                role={error ? 'alert' : undefined}
                aria-live="polite"
            >
                {error || (answer ? answerPreview(answer) : 'Loading live answer...')}
            </pre>
        </Card>
    );
}

export function ApiStart({ coin, client, origin = window.location.origin }) {
    const [result, setResult] = useState({ answer: null, error: '' });
    const path = tokenPath(coin);

    useEffect(() => {
        let active = true;
        setResult({ answer: null, error: '' });

        Promise.resolve()
            .then(() => client.read('token', { COIN: coin, QUERY: 'XCHAIN' }))
            .then(
                (answer) => {
                    if (active) setResult({ answer, error: '' });
                },
                (error) => {
                    if (active) setResult({ answer: null, error: errorText(error) });
                },
            );

        return () => { active = false; };
    }, [client, coin]);

    return (
        <div className={styles.cards}>
            <SdkCard origin={origin} />
            <RestCard
                answer={result.answer}
                error={result.error}
                origin={origin}
                path={path}
            />
        </div>
    );
}
