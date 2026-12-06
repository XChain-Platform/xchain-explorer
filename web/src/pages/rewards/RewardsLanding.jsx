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
import { CalendarCheck, ChartColumn, ChartPie } from 'lucide-react';
import { StatCard } from '../../parts/StatCard.jsx';
import { BarChart } from '../../parts/landing/BarChart.jsx';
import { CalendarHeat } from '../../parts/landing/CalendarHeat.jsx';
import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import { BigFigure, LandingCard } from '../../parts/landing/LandingCard.jsx';
import { int } from '../../parts/format.js';
import {
    activeDays,
    busiestDay,
    dailyBars,
    highlightAt,
    topShare,
    typicalDay,
    typeColor,
} from './rewardsStats.js';
import styles from './rewardsLanding.module.css';

const PHONE_QUERY = '(max-width: 767px)';
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});

function phoneMedia() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
    return window.matchMedia(PHONE_QUERY);
}

function usePhoneLayout() {
    const [phone, setPhone] = useState(() => phoneMedia()?.matches ?? false);

    useEffect(() => {
        const media = phoneMedia();
        if (media === null) return undefined;
        const update = () => setPhone(media.matches);
        update();
        media.addEventListener?.('change', update);
        return () => media.removeEventListener?.('change', update);
    }, []);

    return phone;
}

function rewardSegments(byType) {
    return byType.map((entry, index) => ({
        key: entry.reward_type,
        label: entry.reward_type,
        value: entry.rewards,
        color: typeColor(entry.reward_type, index),
    }));
}

function DailyRewards({ data, phone }) {
    const allDays = data.daily ?? [];
    const shownDays = phone ? allDays.slice(-42) : allDays;
    const threshold = highlightAt(allDays);
    const busiest = busiestDay(allDays);
    const busiestLabel = busiest
        ? DAY_FORMAT.format(new Date(`${busiest.day}T00:00:00Z`))
        : '';
    const chart = dailyBars(shownDays, threshold);
    const note = `About ${typicalDay(allDays)} rewards on a typical day; `
        + `the busiest day was ${busiestLabel} with ${busiest?.rewards ?? 0}. `
        + `Green bars are days with ${threshold} or more.`;

    return (
        <LandingCard
            icon={ChartColumn}
            title="Rewards per day"
            window={phone ? 'last 42 full days, UTC' : 'all 100 full days, UTC'}
            note={note}
            tone="hero"
        >
            <div className={styles.statGrid} aria-label="Reward totals">
                <StatCard label="last 24 h" value={int(data.rewards_24h)} />
                <StatCard label="last 7 days" value={int(data.rewards_7d)} />
                <StatCard label="all time" value={int(data.rewards)} />
            </div>
            <BarChart
                {...chart}
                height={220}
                valueLabels={false}
                tickEvery={14}
                legend={false}
                ariaLabel="Rewards per day"
                emptyText="No rewards in these 100 days"
            />
        </LandingCard>
    );
}

function RewardDays({ data, phone }) {
    const allDays = data.daily ?? [];
    const shownDays = phone ? allDays.slice(-56) : allDays;
    const days = shownDays.map(({ day, rewards }) => ({ day, value: Number(rewards) || 0 }));

    return (
        <LandingCard
            icon={CalendarCheck}
            title="Days with a reward"
            window="all 100 full days, UTC"
        >
            <BigFigure
                value={`${activeDays(allDays)} of 100`}
                label="days had at least one reward"
            />
            <CalendarHeat
                days={days}
                cell={phone ? 24 : 32}
                ariaLabel="Days with a validator reward"
            />
        </LandingCard>
    );
}

function TypeRows({ byType, segments }) {
    return (
        <ol className={styles.typeList} aria-label="Reward types">
            {byType.map((entry, index) => (
                <li className={styles.typeRow} key={entry.reward_type}>
                    <span
                        className={styles.swatch}
                        style={{ backgroundColor: segments[index].color }}
                        aria-hidden="true"
                    />
                    <code className={styles.typeName}>{entry.reward_type}</code>
                    <span className={styles.typeValue}>
                        <strong>{int(entry.rewards)}</strong>
                        <span className={styles.muted}> / {int(entry.amount)} paid</span>
                    </span>
                </li>
            ))}
        </ol>
    );
}

function RewardTypes({ data }) {
    const byType = data.by_type ?? [];
    const segments = rewardSegments(byType);
    const top = topShare(byType, data.rewards);
    const topRow = byType.find(({ reward_type: type }) => type === top.type);
    const remaining = Number(data.rewards) - Number(topRow?.rewards ?? 0);

    return (
        <LandingCard icon={ChartPie} title="By reward type" window="all time">
            <div className={styles.typeSummary}>
                <DonutChart
                    legend={false}
                    segments={segments}
                    centerValue={int(data.rewards)}
                    centerLabel="rewards"
                    ariaLabel="Rewards by type"
                />
                <div className={styles.topType}>
                    <BigFigure value={`${top.percent}%`} label={`are ${top.type}`} />
                    {byType.length > 1 ? (
                        <p className={styles.muted}>
                            The other {byType.length - 1} types share the remaining{' '}
                            {int(remaining)} rewards.
                        </p>
                    ) : null}
                </div>
            </div>
            <TypeRows byType={byType} segments={segments} />
        </LandingCard>
    );
}

export function RewardsLanding({ data, error }) {
    const phone = usePhoneLayout();
    if (data === null || data === undefined || error || Number(data.rewards) === 0) return null;

    return (
        <section className={styles.landing} aria-label="Validator reward statistics">
            <DailyRewards data={data} phone={phone} />
            <div className={styles.lowerGrid}>
                <RewardDays data={data} phone={phone} />
                <RewardTypes data={data} />
            </div>
        </section>
    );
}
