// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import * as Lucide from 'lucide-react';
import { Flame } from 'lucide-react';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { dispenserRowPath } from '../../dispenser/dispenser.js';
import { ago, date, int } from '../../parts/format.js';
import { Leaderboard } from '../../parts/landing/Leaderboard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import { Lot } from './Lot.jsx';
import {
    defaultWindow,
    shareLeft,
    statusGroupOf,
    stockText,
    WINDOWS,
} from './dispenserSummary.js';
import styles from './dispenserLeaderboard.module.css';

const { BatteryLow, Hourglass, Sparkles } = Lucide;

function DispenserIdentity({ row }) {
    const tick = row.give_tick || row.give_coin;
    return (
        <span className={styles.dispenserIdentity}>
            <ChainBadge descriptor={chainDescriptor(row.coin)} size="sm" />
            <TokenIcon coin={row.coin} tick={row.give_tick} />
            <a className={styles.dispenserLink} href={dispenserRowPath(row.coin, row)}>{tick}</a>
        </span>
    );
}

function statusTag(row) {
    const group = statusGroupOf(row.status);
    return <Tag tone={group.tone}>{group.label}</Tag>;
}

function leadingColumns() {
    return [
        {
            key: 'rank', label: '#', width: '5%', numeric: true, render: (row, index) => index + 1,
        },
        {
            key: 'dispenser',
            label: 'Dispenser',
            width: '20%',
            render: (row) => <DispenserIdentity row={row} />,
        },
        {
            key: 'lot',
            label: 'Lot',
            width: '24%',
            desktopOnly: true,
            render: (row) => <Lot row={row} />,
        },
    ];
}

function stockColumn() {
    return {
        key: 'stock',
        label: 'Stock left',
        width: '12%',
        desktopOnly: true,
        render: stockText,
    };
}

function statusColumn() {
    return {
        key: 'status', label: 'Status', width: '10%', render: statusTag,
    };
}

function fallbackClause(lists, windowKey) {
    return windowKey === 'all' && !lists?.['7d']?.length
        ? ', because the last 7 days are empty'
        : '';
}

function windowLabel(windowKey) {
    return WINDOWS.find(({ key }) => key === windowKey)?.label || windowKey;
}

function validKey(windowKey) {
    if (windowKey === '24h') return 'valid_24h';
    if (windowKey === '7d') return 'valid_7d';
    return 'valid';
}

function windowedTabs(leaderboard, windows) {
    const trending = leaderboard?.trending || {};
    const newest = leaderboard?.new || {};
    const trendingWindow = windows.trending;
    const newWindow = windows.new;
    const trendingValidKey = validKey(trendingWindow);

    return [
        {
            id: 'trending',
            label: 'Trending',
            icon: Flame,
            definition: `Most valid dispenses. Window: ${windowLabel(trendingWindow)}`
                + fallbackClause(trending, trendingWindow),
            rows: trending[trendingWindow] || [],
            columns: [
                ...leadingColumns(),
                {
                    key: 'valid',
                    label: 'Valid',
                    width: '7%',
                    numeric: true,
                    render: (row) => int(row[trendingValidKey]),
                },
                {
                    key: 'tries',
                    label: 'Tries',
                    width: '7%',
                    numeric: true,
                    desktopOnly: true,
                    render: (row) => int(row.tries),
                },
                stockColumn(),
                {
                    key: 'last_dispense_time',
                    label: 'Last dispense',
                    width: '15%',
                    desktopOnly: true,
                    render: (row) => ago(row.last_dispense_time),
                },
                statusColumn(),
            ],
        },
        {
            id: 'new',
            label: 'New',
            icon: Sparkles,
            definition: `Newest dispensers. Window: ${windowLabel(newWindow)}`
                + fallbackClause(newest, newWindow),
            rows: newest[newWindow] || [],
            columns: [
                ...leadingColumns(),
                stockColumn(),
                {
                    key: 'created_time',
                    label: 'Created',
                    width: '15%',
                    render: (row) => ago(row.created_time),
                },
                statusColumn(),
            ],
        },
    ];
}

function fixedTabs(leaderboard) {
    return [
        {
            id: 'expiring',
            label: 'Expiring soon',
            icon: Hourglass,
            definition: 'Open dispensers closest to expiry',
            rows: leaderboard?.expiring_soon || [],
            columns: [
                ...leadingColumns(),
                stockColumn(),
                {
                    key: 'expiration',
                    label: 'Expires',
                    width: '15%',
                    render: (row) => date(row.expiration),
                },
                statusColumn(),
            ],
        },
        {
            id: 'soldout',
            label: 'Nearly sold out',
            icon: BatteryLow,
            definition: 'Open dispensers with the least stock left',
            rows: leaderboard?.nearly_sold_out || [],
            columns: [
                ...leadingColumns(),
                stockColumn(),
                {
                    key: 'left',
                    label: 'Left',
                    width: '15%',
                    numeric: true,
                    render: shareLeft,
                },
                statusColumn(),
            ],
        },
    ];
}

function firstWindows(leaderboard) {
    return {
        trending: defaultWindow(leaderboard?.trending),
        new: defaultWindow(leaderboard?.new),
    };
}

function boardTabs(leaderboard, windows) {
    return [...windowedTabs(leaderboard, windows), ...fixedTabs(leaderboard)];
}

function firstTab(leaderboard) {
    const tabs = boardTabs(leaderboard, firstWindows(leaderboard));
    return (tabs.find(({ rows }) => rows.length > 0) ?? tabs[0]).id;
}

export function DispenserLeaderboard({ leaderboard }) {
    const [activeTab, setActiveTab] = useState(() => firstTab(leaderboard));
    const [windows, setWindows] = useState(() => firstWindows(leaderboard));
    const showWindowControl = activeTab === 'trending' || activeTab === 'new';
    const tabs = boardTabs(leaderboard, windows);

    const setWindow = (windowKey) => {
        setWindows((current) => ({ ...current, [activeTab]: windowKey }));
    };

    const windowControl = showWindowControl ? (
        <div className={styles.windows} role="group" aria-label="Leaderboard window">
            {WINDOWS.map(({ key, label }) => (
                <button
                    className={styles.window}
                    type="button"
                    aria-pressed={windows[activeTab] === key}
                    onClick={() => setWindow(key)}
                    key={key}
                >
                    {label}
                </button>
            ))}
        </div>
    ) : null;

    return (
        <section className={styles.root}>
            <h2 className={styles.heading}>Leaderboard</h2>
            <Leaderboard
                label="Dispenser leaderboards"
                tabs={tabs}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                control={windowControl}
                emptyText="No dispensers in this window"
                rowKey={(row) => `${row.coin}:${row.action_index}`}
            />
        </section>
    );
}
