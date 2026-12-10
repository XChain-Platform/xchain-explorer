// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChartColumn } from 'lucide-react';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    timeZone: 'UTC',
});
const MONTH_LONG_FORMATTER = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    timeZone: 'UTC',
});
const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    timeZone: 'UTC',
    year: 'numeric',
});
const SERIES = [
    { key: 'stakes', label: 'stake actions', color: 'var(--xc-info)' },
    { key: 'unstakes', label: 'unstake actions', color: 'var(--xc-warning)' },
];

function monthDate(month) {
    const [year, number] = month.split('-').map(Number);
    return new Date(Date.UTC(year, number - 1, 1));
}

function monthWindow(months) {
    if (!months?.length) return null;

    const first = monthDate(months[0].month);
    const last = monthDate(months.at(-1).month);
    if (months.length === 1) return `${MONTH_FORMATTER.format(first)}, UTC`;
    if (first.getUTCFullYear() === last.getUTCFullYear()) {
        return `${MONTH_FORMATTER.format(first)} to ${MONTH_FORMATTER.format(last)}, UTC`;
    }
    return `${MONTH_FORMATTER.format(first)} ${first.getUTCFullYear()} to `
        + `${MONTH_FORMATTER.format(last)} ${last.getUTCFullYear()}, UTC`;
}

function inactivityNote(months) {
    if (!months?.length) return null;

    const lastActiveIndex = months.findLastIndex((month) => (
        Number(month.stakes) > 0 || Number(month.unstakes) > 0
    ));
    if (lastActiveIndex < 0 || lastActiveIndex === months.length - 1) return null;

    const activeDate = monthDate(months[lastActiveIndex].month);
    const finalDate = monthDate(months.at(-1).month);
    const label = activeDate.getUTCFullYear() === finalDate.getUTCFullYear()
        ? MONTH_LONG_FORMATTER.format(activeDate)
        : MONTH_YEAR_FORMATTER.format(activeDate);
    return `Nothing since ${label}.`;
}

function StakeMonthsCard({ months }) {
    const bars = months?.map((month) => ({
        key: month.month,
        label: MONTH_FORMATTER.format(monthDate(month.month)),
        values: { stakes: month.stakes, unstakes: month.unstakes },
    })) ?? [];

    return (
        <LandingCard
            icon={ChartColumn}
            title="Stakes and unstakes by month"
            window={monthWindow(months)}
            note={inactivityNote(months)}
        >
            {months === null ? (
                <p
                    aria-busy="true"
                    style={{ color: 'var(--xc-text-muted)', margin: 0 }}
                >
                    Loading
                </p>
            ) : (
                <BarChart
                    bars={bars}
                    series={SERIES}
                    height={160}
                    valueLabels
                    legend
                    layout="grouped"
                    ariaLabel="Stake and unstake actions per month"
                    emptyText="No stake or unstake actions yet"
                />
            )}
        </LandingCard>
    );
}

export { StakeMonthsCard };
