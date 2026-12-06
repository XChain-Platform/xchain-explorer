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
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './ordersPerDayCard.module.css';

function hasDailyOrders(daily) {
    return daily.some(({ counts }) => (
        Object.values(counts).some((count) => Number(count) > 0)
    ));
}

function newestOrderText(data) {
    if (data.last_time === null) return 'No order has been placed yet.';

    const days = Math.floor((data.now - data.last_time) / 86400);
    let age = `${days} days ago`;
    if (days === 0) age = 'today';
    if (days === 1) age = '1 day ago';

    return `Newest order: ${data.last_date}, ${age}. The all-time weekly chart above is the fallback.`;
}

function OrdersPerDayCard({ data }) {
    let content = <p className={styles.loading} aria-busy="true">Loading</p>;

    if (data !== null && hasDailyOrders(data.daily)) {
        const bars = data.daily.map(({ t, label, counts }) => ({
            key: String(t),
            label,
            values: counts,
        }));
        const series = data.coins.map((coin) => ({
            key: coin,
            label: CHAIN_LABELS[baseOf(coin)],
            color: chainDescriptor(coin).color,
        }));

        content = (
            <BarChart
                bars={bars}
                series={series}
                legend={data.coins.length > 1}
                tickEvery={2}
                ariaLabel="Orders per day, last 14 days"
            />
        );
    } else if (data !== null) {
        content = (
            <div className={styles.empty}>
                <Lucide.Moon size={18} aria-hidden="true" />
                <div className={styles.emptyCopy}>
                    <strong>No orders in the last 14 days</strong>
                    <span>{newestOrderText(data)}</span>
                </div>
            </div>
        );
    }

    return (
        <LandingCard icon={Lucide.CalendarDays} title="Orders per day" window="last 14 days">
            {content}
        </LandingCard>
    );
}

export { OrdersPerDayCard };
