// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Children, cloneElement } from 'react';
import { Clock3 } from 'lucide-react';
import { Card } from '../../parts/Card.jsx';
import { PageState } from '../../shell/PageState.jsx';
import { DispenserCharts } from './DispenserCharts.jsx';
import { DispenserLeaderboard } from './DispenserLeaderboard.jsx';
import { DispenserRecords } from './DispenserRecords.jsx';
import { DispenserTotals } from './DispenserTotals.jsx';
import { mergeSummaries, sectionReady } from './dispenserSummary.js';
import styles from './dispensersLanding.module.css';

const CHART_SECTIONS = Object.freeze([
    ['dispenses', 'Dispenses per week'],
    ['dispensers', 'Status'],
    ['runway', 'Expiry runway'],
]);

function CountingSection({ title }) {
    return (
        <Card className={styles.countingCard}>
            <h2 className={styles.countingTitle}>
                <Clock3 size={18} aria-hidden="true" />
                {title}
            </h2>
            <p className={styles.counting}>Still counting</p>
        </Card>
    );
}

function DispenserChartSections({ summary }) {
    const charts = DispenserCharts({ summary });
    const chartCards = Children.toArray(charts.props.children);

    return cloneElement(charts, {}, CHART_SECTIONS.map(([section, title], index) => (
        sectionReady(summary, section)
            ? chartCards[index]
            : <CountingSection title={title} key={section} />
    )));
}

export async function loadDispensersLanding({ client, coins }) {
    const chains = await Promise.all(coins.map(async (coin) => {
        try {
            const summary = await client.read('dispenserStats', { COIN: coin });
            return { coin, summary, error: null };
        } catch (error) {
            return { coin, summary: null, error };
        }
    }));
    const loaded = chains.filter(({ summary }) => summary != null);

    return {
        chains,
        merged: loaded.length ? mergeSummaries(loaded) : null,
    };
}

export function DispensersBody({ data, error }) {
    if (data === null) return <PageState loading={error == null} error={error} />;
    if (data.merged === null) {
        return <Card><p className={styles.unavailable}>Dispenser summary unavailable.</p></Card>;
    }

    const { merged } = data;
    return (
        <div className={styles.stack}>
            <DispenserTotals chains={data.chains} merged={merged} />
            <DispenserChartSections summary={merged} />
            {sectionReady(merged, 'leaderboard')
                ? <DispenserLeaderboard leaderboard={merged.leaderboard} />
                : <CountingSection title="Leaderboard" />}
            {sectionReady(merged, 'records')
                ? <DispenserRecords records={merged.records} />
                : <CountingSection title="Notable records" />}
        </div>
    );
}

export function dispensersSub({ coins = [], data }) {
    const chains = data?.chains ?? [];
    const hasCount = data !== null
        && chains.length > 0
        && chains.every(({ summary, error }) => (
            !error && typeof summary?.dispensers?.total === 'number'
        ));
    const prefix = hasCount
        ? `${chains.reduce((total, chain) => total + chain.summary.dispensers.total, 0)
            .toLocaleString('en-US')} dispensers, newest first`
        : 'Newest first';

    return coins.length > 1 ? `${prefix}, all networks together` : prefix;
}
