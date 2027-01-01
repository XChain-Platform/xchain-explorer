// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { BarChart3, CalendarClock, PieChart } from 'lucide-react';
import { Card } from '../../parts/Card.jsx';
import { int } from '../../parts/format.js';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import {
    runwayDays,
    shortDay,
    statusGroups,
    weeklyBuckets,
} from './dispenserSummary.js';
import styles from './dispenserCharts.module.css';

const FORTNIGHT_SECONDS = 14 * 86400;
const DISPENSE_SERIES = Object.freeze([
    Object.freeze({ key: 'valid', label: 'Valid', color: 'var(--xc-success)' }),
    Object.freeze({ key: 'failed', label: 'Failed', color: 'var(--xc-danger-fg)' }),
]);
const RUNWAY_SERIES = Object.freeze([
    Object.freeze({ key: 'count', label: 'Closing', color: 'var(--xc-warning-text)' }),
]);

function ChartHeader({ icon: Icon, title, subtitle, tone }) {
    return (
        <header className={styles.header}>
            <span className={`${styles.icon} ${styles[tone]}`}>
                <Icon size={18} aria-hidden="true" />
            </span>
            <div className={styles.heading}>
                <h2 className={styles.title}>{title}</h2>
                <p className={styles.subtitle}>{subtitle}</p>
            </div>
        </header>
    );
}

function weeklySubtitle(buckets, dispenses, now) {
    const first = buckets[0];
    const range = first && now != null
        ? `All time, ${shortDay(first.t)} to ${shortDay(now)}`
        : 'All time';
    const lastTime = dispenses.last_time;
    const inactive = lastTime == null
        || (now != null && Number(lastTime) < Number(now) - FORTNIGHT_SECONDS);
    return inactive ? `${range}; no dispenses in the last 14 days` : range;
}

function chartBars(rows, valueKeys) {
    return rows.map((row) => ({
        key: String(row.t),
        label: shortDay(row.t),
        values: Object.fromEntries(valueKeys.map((key) => [key, row[key]])),
    }));
}

export function DispenserCharts({ summary = {} }) {
    const now = summary.now;
    const dispenses = summary.dispenses || {};
    const dispensers = summary.dispensers || {};
    const runway = summary.runway || {};
    const weeks = weeklyBuckets(dispenses, now);
    const runwayResult = runwayDays(runway, now);
    const runwayEmpty = Number(runway.next_30d) === 0;
    const runwayCaption = runwayEmpty
        ? 'No open dispenser expires in the next 30 days'
        : runwayResult.busiest
            ? `${int(runwayResult.busiest.count)} close on ${shortDay(runwayResult.busiest.t)}; `
                + `${int(runway.within_7d)} within 7 days`
            : null;

    return (
        <div className={styles.charts}>
            <Card className={styles.card}>
                <ChartHeader
                    icon={BarChart3}
                    title="Dispenses per week"
                    subtitle={weeklySubtitle(weeks, dispenses, now)}
                    tone="success"
                />
                <BarChart
                    bars={chartBars(weeks, ['valid', 'failed'])}
                    series={DISPENSE_SERIES}
                    tickEvery={4}
                    ariaLabel="Dispenses per week"
                    emptyText="No dispenses yet"
                />
            </Card>
            <Card className={styles.card}>
                <ChartHeader
                    icon={PieChart}
                    title="Status"
                    subtitle="All dispensers, all time"
                    tone="info"
                />
                {Number(dispensers.total) === 0 ? (
                    <Card><p className={styles.empty}>No dispensers yet</p></Card>
                ) : (
                    <div className={styles.ring}>
                        <DonutChart
                            segments={statusGroups(dispensers.by_status).map((group) => ({
                                ...group,
                                value: group.count,
                            }))}
                            centerValue={int(dispensers.total)}
                            centerLabel="dispensers"
                            ariaLabel="Dispenser status"
                        />
                    </div>
                )}
            </Card>
            <Card className={styles.card}>
                <ChartHeader
                    icon={CalendarClock}
                    title="Expiry runway"
                    subtitle="Open dispensers closing per day, next 30 days"
                    tone="warning"
                />
                <BarChart
                    bars={chartBars(runwayResult.days, ['count'])}
                    series={RUNWAY_SERIES}
                    tickEvery={7}
                    legend={false}
                    ariaLabel="Expiry runway"
                />
                {runwayCaption ? <p className={styles.caption}>{runwayCaption}</p> : null}
            </Card>
        </div>
    );
}
