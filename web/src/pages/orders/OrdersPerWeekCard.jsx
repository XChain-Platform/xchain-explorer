// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import * as LucideIcons from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';

const LOADING_STYLE = {
    color: 'var(--xc-text-muted)',
    margin: 0,
};

function chartNote(data) {
    const prefix = 'Weeks start Monday.';
    if (data.last_time === null) return prefix;

    const quietDays = Math.floor((data.now - data.last_time) / 86400);
    if (quietDays < 7) return prefix;

    const scope = data.coins.length === 1 ? 'this chain.' : 'any chain.';
    return `${prefix} The last ${quietDays} days had no new order on ${scope}`;
}

export function OrdersPerWeekCard({ data }) {
    const window = data === null
        || data.first_time === null
        || data.first_time >= data.weeks_from
        ? 'all time, by week'
        : 'last 104 weeks, by week';

    if (data === null) {
        return (
            <LandingCard icon={LucideIcons.ChartColumn} title="Orders per week" window={window}>
                <p style={LOADING_STYLE} aria-busy="true">Loading</p>
            </LandingCard>
        );
    }

    const bars = data.weekly.map(({ t, label, counts }) => ({
        key: String(t),
        label,
        values: counts,
    }));
    const series = data.coins.map((coin) => ({
        key: coin,
        label: CHAIN_LABELS[baseOf(coin)],
        color: chainDescriptor(coin).color,
    }));
    const singleChain = data.coins.length === 1;

    return (
        <LandingCard
            icon={LucideIcons.ChartColumn}
            title="Orders per week"
            window={window}
            note={chartNote(data)}
        >
            <BarChart
                bars={bars}
                series={series}
                valueLabels
                tickEvery={Math.max(1, Math.ceil(bars.length / 7))}
                legend={!singleChain}
                ariaLabel={singleChain ? 'Orders per week' : 'Orders per week by chain'}
                emptyText="No orders yet"
            />
        </LandingCard>
    );
}
