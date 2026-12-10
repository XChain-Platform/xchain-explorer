// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as Lucide from 'lucide-react';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import styles from './actionsPerDayCard.module.css';

const { ChartColumn } = Lucide;

export function ActionsPerDayCard({ days, series, caption }) {
    const bars = days?.map((day) => ({
        key: String(day.t),
        label: day.label,
        values: day.values,
    }));

    return (
        <LandingCard
            className={styles.card}
            icon={ChartColumn}
            title="Actions per day"
            window="last 30 days"
        >
            {days === null ? (
                <p className={styles.unavailable}>Unavailable right now</p>
            ) : (
                <>
                    <BarChart
                        bars={bars}
                        series={series}
                        height={240}
                        valueLabels={false}
                        tickEvery={5}
                        legend={series.length > 1}
                        ariaLabel="Actions per day, last 30 days"
                        emptyText="No actions in the last 30 days"
                    />
                    {caption !== null ? <p className={styles.caption}>{caption}</p> : null}
                </>
            )}
        </LandingCard>
    );
}
