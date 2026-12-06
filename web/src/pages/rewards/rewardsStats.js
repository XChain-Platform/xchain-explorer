// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { chainDescriptor } from '../../shell/SearchResults.jsx';

const SERIES_PALETTE = Object.freeze([
    '#3D9BCB', '#A78BFA', '#2DD4BF', '#6E93D6', '#C2A633', '#E07F0A',
]);

const CHAIN_TYPES = Object.freeze({
    anchor_BTC: 'BTC',
    anchor_LTC: 'LTC',
    anchor_DOGE: 'DOGE',
});

const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});

function rewardCount(entry) {
    const count = Number(entry?.rewards);
    return Number.isFinite(count) ? count : 0;
}

function dayLabel(day) {
    return DAY_FORMAT.format(new Date(`${day}T00:00:00Z`));
}

export function typicalDay(daily) {
    const counts = (daily ?? []).map(rewardCount).sort((left, right) => left - right);
    if (counts.length === 0) return 0;

    const middle = Math.floor(counts.length / 2);
    const median = counts.length % 2 === 1
        ? counts[middle]
        : (counts[middle - 1] + counts[middle]) / 2;
    return Math.round(median);
}

export function busiestDay(daily) {
    return (daily ?? []).reduce((busiest, entry) => {
        const candidate = { day: entry.day, rewards: rewardCount(entry) };
        if (busiest === null || candidate.rewards > busiest.rewards) return candidate;
        if (candidate.rewards === busiest.rewards && candidate.day > busiest.day) return candidate;
        return busiest;
    }, null);
}

export function highlightAt(daily) {
    const maximum = Math.max(0, ...(daily ?? []).map(rewardCount));
    return Math.max(1, Math.ceil(maximum * 0.75));
}

export function activeDays(daily) {
    return (daily ?? []).filter((entry) => rewardCount(entry) >= 1).length;
}

export function topShare(byType, total) {
    const top = (byType ?? []).reduce((leader, entry) => (
        leader === null || rewardCount(entry) > rewardCount(leader) ? entry : leader
    ), null);
    const totalRewards = Number(total);
    const percent = top && Number.isFinite(totalRewards) && totalRewards > 0
        ? Math.round(rewardCount(top) / totalRewards * 100)
        : 0;
    return { type: top?.reward_type ?? '', percent };
}

export function typeColor(type, index) {
    const chain = CHAIN_TYPES[type];
    if (chain) return chainDescriptor(chain).color;
    const paletteIndex = Math.abs(Number(index) || 0) % SERIES_PALETTE.length;
    return SERIES_PALETTE[paletteIndex];
}

export function dailyBars(daily, at) {
    const threshold = Number(at);
    return {
        bars: (daily ?? []).map((entry) => {
            const count = rewardCount(entry);
            const busy = count >= threshold;
            return {
                key: entry.day,
                label: dayLabel(entry.day),
                values: {
                    normal: busy ? 0 : count,
                    busy: busy ? count : 0,
                },
            };
        }),
        series: [
            { key: 'normal', label: 'rewards', color: 'var(--xc-accent-primary)' },
            { key: 'busy', label: 'rewards on a busy day', color: 'var(--xc-success)' },
        ],
    };
}
