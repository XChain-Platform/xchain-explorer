// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Activity,
    ChartColumn,
    ChartNoAxesCombined,
    Clock,
    Hourglass,
    Layers,
} from 'lucide-react';
import { actionIcon } from '../../actions/ActionIcon.jsx';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { ActionMixCard } from './ActionMixCard.jsx';
import { ActionsPerDayCard } from './ActionsPerDayCard.jsx';
import { ActivityTiles } from './ActivityTiles.jsx';
import { loadActionsLanding } from './actionsLandingData.js';
import { RecordsByTypeCard } from './RecordsByTypeCard.jsx';
import styles from './actionsLanding.module.css';

const MUTED = { color: 'var(--xc-text-muted)' };
const TILE_DEFINITIONS = [
    { key: 'total', label: 'Total actions', Icon: Activity },
    { key: 'recent', label: 'Last 24 hours', Icon: Clock },
    { key: 'latest', label: 'Latest action', Icon: null },
    { key: 'mempool', label: 'Mempool', Icon: Hourglass },
];

function isCounting(data, ...sections) {
    return sections.some((section) => data?.counting?.includes(section));
}

function tileText(key, data) {
    if (data[key] === null || isCounting(data, key)) return 'Still counting';
    if (key === 'total') {
        return typeof data.total.value === 'number' ? int(data.total.value) : 'Still counting';
    }
    if (key === 'recent') return `${int(data.recent.h24)} actions`;
    if (key === 'latest') return data.latest.action;
    return data.mempool.pending === null ? 'Still counting' : `${int(data.mempool.pending)} pending`;
}

function tileSub(key, data) {
    if (data[key] === null || isCounting(data, key)) return null;
    if (key === 'total') return 'all time';
    if (key === 'recent') return 'last 24 hours';
    if (key === 'latest') return `${data.latest.label} block ${int(data.latest.block)}`;
    return 'right now';
}

function StatusTiles({ data = null, loading = false }) {
    return (
        <section
            className={styles.tiles}
            aria-label="Action statistics"
            aria-busy={loading ? 'true' : undefined}
        >
            {TILE_DEFINITIONS.map(({ key, label, Icon }) => {
                const TileIcon = key === 'latest' ? actionIcon(data?.latest) : Icon;
                return (
                    <StatCard
                        className={styles.statusTile}
                        key={key}
                        label={(
                            <span className={styles.tileLabel}>
                                <TileIcon size={14} aria-hidden="true" />
                                <span>{label}</span>
                            </span>
                        )}
                        value={<small style={MUTED}>{loading ? 'Loading' : tileText(key, data)}</small>}
                        sub={loading ? null : (
                            <small className={styles.tileSub} style={MUTED}>{tileSub(key, data)}</small>
                        )}
                    />
                );
            })}
        </section>
    );
}

function SectionStatus({ icon, title, window }) {
    return (
        <LandingCard icon={icon} title={title} window={window}>
            <small style={MUTED}>Still counting</small>
        </LandingCard>
    );
}

function chainNames(coins) {
    return new Intl.ListFormat('en-US').format(coins.map((coin) => (
        CHAIN_LABELS[baseOf(coin)] ?? coin
    )));
}

function hasCompleteTiles(data) {
    return TILE_DEFINITIONS.every(({ key }) => data[key] !== null && !isCounting(data, key))
        && typeof data.total.value === 'number'
        && data.mempool.pending !== null;
}

export function ActionsLandingBody({ data, error }) {
    if (error) {
        return <small style={MUTED}>Activity figures are unavailable right now.</small>;
    }
    if (data === null) return <StatusTiles loading />;

    const mixCounting = data.mix === null || isCounting(data, 'mix', 'by_type');
    const daysCounting = data.days === null || isCounting(data, 'days');
    const recordsCounting = data.records === null || isCounting(data, 'records');

    return (
        <div className={styles.body}>
            {hasCompleteTiles(data) ? (
                <ActivityTiles
                    total={data.total}
                    recent={data.recent}
                    latest={data.latest}
                    mempool={data.mempool}
                />
            ) : <StatusTiles data={data} />}
            <div className={styles.breakdown}>
                {mixCounting ? (
                    <SectionStatus
                        icon={ChartNoAxesCombined}
                        title="Action mix"
                        window="last 30 days"
                    />
                ) : <ActionMixCard mix={data.mix} series={data.series} />}
                {daysCounting ? (
                    <SectionStatus
                        icon={ChartColumn}
                        title="Actions per day"
                        window="last 30 days"
                    />
                ) : (
                    <ActionsPerDayCard
                        days={data.days}
                        series={data.series}
                        caption={data.caption}
                    />
                )}
            </div>
            {recordsCounting ? (
                <SectionStatus icon={Layers} title="Records by type" window="all time" />
            ) : <RecordsByTypeCard records={data.records} />}
            {data.unavailable.length > 0 ? (
                <small style={MUTED}>
                    These figures leave out {chainNames(data.unavailable)}, which did not answer.
                </small>
            ) : null}
        </div>
    );
}

function listSub({ coins, data }) {
    const everyChain = coins.length > 1 ? ', every chain' : '';
    const fallback = `Newest first${everyChain}`;
    if (data === null || data.unavailable.length > 0 || typeof data.total?.value !== 'number') {
        return fallback;
    }
    return `${data.total.value.toLocaleString('en-US')} actions, newest first${everyChain}`;
}

export const actionsLanding = {
    load: ({ client, coins }) => loadActionsLanding({ client, coins }),
    Body: ActionsLandingBody,
    listTitle: 'All actions',
    listSub,
};
