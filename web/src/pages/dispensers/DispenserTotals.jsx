// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Fragment } from 'react';
import { CircleX } from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { Card } from '../../parts/Card.jsx';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { ago, int } from '../../parts/format.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { sectionReady, statusGroups } from './dispenserSummary.js';
import styles from './dispenserTotals.module.css';

const COUNTING = 'Still counting';
const LONG_VALUE = 12;
const TOTALS = Object.freeze([
    ['dispensers', 'dispensers', ({ dispensers }) => int(dispensers.total)],
    ['open', 'dispensers', ({ dispensers }) => int(dispensers.by_status?.open)],
    ['dispenses', 'dispenses', ({ dispenses }) => int(dispenses.total)],
    ['valid', 'dispenses', ({ dispenses }) => int(dispenses.valid)],
    ['new in the last 7 days', 'dispensers', ({ dispensers }) => int(dispensers.new_7d)],
    ['last dispense', 'dispenses', ({ dispenses }) => (
        dispenses.last_time == null ? 'None yet' : ago(dispenses.last_time)
    )],
]);

function chainName(coin) {
    return CHAIN_LABELS[baseOf(coin)] ?? coin;
}

function Figures({ items }) {
    return items.map(([label, value], index) => (
        <Fragment key={label}>
            {index > 0 ? ' ' : ''}
            <span className={styles.figure}>
                <b>{value}</b>
                {` ${label}${index < items.length - 1 ? ' ·' : ''}`}
            </span>
        </Fragment>
    ));
}

// Names every status but open, which stands beside the total already.
function closedStatuses({ dispensers }) {
    return statusGroups(dispensers.by_status)
        .filter(({ key, count }) => key !== 'open' && count > 0)
        .map(({ label, count }) => [label.toLowerCase(), int(count)]);
}

function NetworkFigures({ summary }) {
    const { dispensers, dispenses } = summary;
    const closed = closedStatuses(summary);
    return (
        <>
            <p>
                <Figures
                    items={[
                        ['dispensers', int(dispensers.total)],
                        ['open', int(dispensers.by_status?.open)],
                        ['dispenses', int(dispenses.total)],
                        ['valid', int(dispenses.valid)],
                    ]}
                />
            </p>
            {closed.length > 0 ? <p><Figures items={closed} /></p> : null}
        </>
    );
}

function NetworkEntry({ chain: { coin, summary, error } }) {
    const name = chainName(coin);
    const failed = Boolean(error) || summary == null;
    const ready = !failed
        && sectionReady(summary, 'dispensers')
        && sectionReady(summary, 'dispenses');
    const lastTime = summary?.dispenses?.last_time;

    return (
        <div className={styles.network} role="group" aria-label={`${name} summary`}>
            <div className={styles.networkHead}>
                <ChainChip descriptor={chainDescriptor(coin)} label={name} />
                {ready ? (
                    <span>{lastTime == null ? 'no dispenses yet' : `last dispense ${ago(lastTime)}`}</span>
                ) : null}
            </div>
            {failed ? (
                <p className={styles.failed}>
                    <CircleX size={14} aria-hidden="true" />
                    <span>Could not load this chain&apos;s summary.</span>
                </p>
            ) : ready ? <NetworkFigures summary={summary} /> : <p>{COUNTING}</p>}
        </div>
    );
}

export function DispenserTotals({ chains = [], merged }) {
    const missing = chains
        .filter(({ summary, error }) => error || summary == null)
        .map(({ coin }) => chainName(coin));

    return (
        <Card className={styles.card}>
            <dl className={styles.totals} role="group" aria-label="Dispenser totals">
                {TOTALS.map(([label, section, read]) => {
                    const value = sectionReady(merged, section) ? read(merged) : COUNTING;
                    return (
                        <div className={styles.total} key={label}>
                            <dt>{label}</dt>
                            <dd className={value.length > LONG_VALUE ? styles.long : undefined}>{value}</dd>
                        </div>
                    );
                })}
            </dl>
            {missing.length > 0 ? (
                <p className={styles.note}>
                    These figures leave out {new Intl.ListFormat('en-US').format(missing)}, which did not answer.
                </p>
            ) : null}
            {chains.length > 1 ? (
                <div className={styles.networks}>
                    <div className={styles.networkRow}>
                        {chains.map((chain) => <NetworkEntry chain={chain} key={chain.coin} />)}
                    </div>
                </div>
            ) : null}
        </Card>
    );
}
