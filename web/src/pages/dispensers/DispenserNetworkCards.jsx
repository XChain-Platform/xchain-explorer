// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { CircleX } from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { ago, int } from '../../parts/format.js';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { statusGroups } from './dispenserSummary.js';
import styles from './dispenserNetworkCards.module.css';

const STAT_FIELDS = Object.freeze([
    ['dispensers', (summary) => summary.dispensers?.total],
    ['open', (summary) => summary.dispensers?.by_status?.open],
    ['dispenses', (summary) => summary.dispenses?.total],
    ['valid', (summary) => summary.dispenses?.valid],
]);
const CARD_SECTIONS = Object.freeze({
    dispensers: 'dispenser',
    dispenses: 'dispense_week',
});

function isCounting(summary) {
    const counting = summary?.counting ?? [];
    return Object.entries(CARD_SECTIONS).some(([section, family]) => (
        summary?.[section] == null
        || counting.includes(section)
        || counting.includes(family)
    ));
}

function statusSegments(summary) {
    return statusGroups(summary?.dispensers?.by_status)
        .filter(({ count }) => count > 0)
        .map(({ key, label, count, color }) => ({ key, label, value: count, color }));
}

function CountingState({ summary }) {
    const allSectionsMissing = Object.keys(CARD_SECTIONS)
        .every((section) => summary?.[section] == null);

    return (
        <small className={styles.error} role="status" aria-label="Still counting">
            {allSectionsMissing ? (
                <><span>Still</span>{' '}<span>counting</span></>
            ) : 'Still counting'}
        </small>
    );
}

function ChainHeader({ coin, summary }) {
    const chainName = CHAIN_LABELS[baseOf(coin)];
    const lastTime = summary?.dispenses?.last_time;

    return (
        <div className={styles.header}>
            <ChainChip descriptor={chainDescriptor(coin)} label={chainName} />
            {summary ? (
                <span className={styles.lastDispense}>
                    {lastTime == null ? 'no dispenses yet' : `last dispense ${ago(lastTime)}`}
                </span>
            ) : null}
        </div>
    );
}

function NetworkCard({ chain: { coin, summary, error } }) {
    const chainName = CHAIN_LABELS[baseOf(coin)];
    const failed = Boolean(error) || summary == null;
    const counting = !failed && isCounting(summary);

    return (
        <Card className={styles.card}>
            <ChainHeader coin={coin} summary={failed ? null : summary} />
            {failed ? (
                <p className={styles.error}>
                    <CircleX size={16} aria-hidden="true" />
                    <span>Could not load this chain&apos;s summary.</span>
                </p>
            ) : counting ? (
                <CountingState summary={summary} />
            ) : (
                <>
                    <dl
                        className={styles.stats}
                        role="group"
                        aria-label={`${chainName} summary`}
                    >
                        {STAT_FIELDS.map(([label, read]) => (
                            <div className={styles.stat} key={label}>
                                <dt className={styles.statLabel}>{label}</dt>
                                <dd className={styles.statValue}>{int(read(summary))}</dd>
                            </div>
                        ))}
                    </dl>
                    <SegmentBar
                        segments={statusSegments(summary)}
                        ariaLabel={`${chainName} dispenser status`}
                    />
                </>
            )}
        </Card>
    );
}

export function DispenserNetworkCards({ chains = [] }) {
    return (
        <div className={styles.grid}>
            {chains.map((chain) => <NetworkCard chain={chain} key={chain.coin} />)}
        </div>
    );
}
