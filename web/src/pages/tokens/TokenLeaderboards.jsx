// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import * as Lucide from 'lucide-react';
import { Flame, Store, Users } from 'lucide-react';
import { TokenIcon } from '../../actions/TokenIcon.jsx';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { ChainChip } from '../../parts/ChainChip.jsx';
import { ago, amt, int } from '../../parts/format.js';
import { LeaderBar, Leaderboard } from '../../parts/landing/Leaderboard.jsx';
import { Sparkline } from '../../parts/landing/Sparkline.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './tokenLeaderboards.module.css';

const SPARKLINE_LABEL = 'Actions per day, last 7 days';
const { ChartColumn, Sparkles } = Lucide;

function chainName(coin) {
    return CHAIN_LABELS[baseOf(coin)] ?? coin;
}

function tokenPath({ coin, tick }) {
    return `/${coin}/token/${encodeURIComponent(tick)}`;
}

function tokenIdentity(row) {
    return (
        <span className={styles.tokenIdentity}>
            <TokenIcon coin={row.coin} tick={row.tick} />
            <a className={styles.tokenLink} href={tokenPath(row)}>{row.tick}</a>
        </span>
    );
}

function previewIdentity(row) {
    return (
        <span className={styles.previewIdentity}>
            <span className={styles.previewBadge}>
                <ChainBadge descriptor={chainDescriptor(row.coin)} size="sm" />
            </span>
            <TokenIcon coin={row.coin} tick={row.tick} />
            <a className={styles.tokenLink} href={tokenPath(row)}>{row.tick}</a>
        </span>
    );
}

function plural(value, singular, pluralForm = `${singular}s`) {
    return `${int(value)} ${Number(value) === 1 ? singular : pluralForm}`;
}

function supplyColumn(desktopOnly = false) {
    return {
        key: 'supply',
        label: 'Supply',
        width: '13%',
        numeric: true,
        desktopOnly,
        render: (row) => amt(row.supply, 2),
    };
}

function mintedColumn() {
    return {
        key: 'minted',
        label: 'Minted',
        width: '13%',
        desktopOnly: true,
        render: (row) => mintedText(row.supply, row.max_supply),
    };
}

function registeredColumn(desktopOnly = false) {
    return {
        key: 'registered',
        label: 'Registered',
        width: '13%',
        desktopOnly,
        render: (row) => ago(row.block_time),
    };
}

function leadingColumns() {
    return [
        {
            key: 'rank', label: '#', width: '5%', numeric: true, render: (row) => row.rank,
        },
        {
            key: 'token',
            label: 'Token',
            width: '20%',
            subline: (row) => chainName(row.coin),
            render: tokenIdentity,
        },
        {
            key: 'chain',
            label: 'Chain',
            width: '13%',
            desktopOnly: true,
            render: (row) => (
                <ChainChip descriptor={chainDescriptor(row.coin)} label={chainName(row.coin)} />
            ),
        },
    ];
}

function sparkline(row) {
    return (
        <Sparkline
            points={row.daily}
            color={chainDescriptor(row.coin).color}
            label={SPARKLINE_LABEL}
        />
    );
}

function rowsFor(data, id) {
    return data === null ? null : data.boards[id];
}

export function mintedText(supply, maxSupply) {
    if (maxSupply == null || maxSupply === '' || Number(maxSupply) === 0) return 'No max';

    const supplyInteger = /^\d+$/.test(String(supply)) ? BigInt(supply) : null;
    const maxInteger = /^\d+$/.test(String(maxSupply)) ? BigInt(maxSupply) : null;
    if (supplyInteger !== null && maxInteger !== null) {
        if (supplyInteger === maxInteger) return '100% of max';
        if (supplyInteger * 100n >= maxInteger) {
            return `${supplyInteger * 100n / maxInteger}% of max`;
        }
        if (supplyInteger * 10000n >= maxInteger) {
            const hundredths = supplyInteger * 10000n / maxInteger;
            const fraction = (hundredths % 100n).toString().padStart(2, '0');
            return `${hundredths / 100n}.${fraction}% of max`;
        }
        return supplyInteger > 0n ? 'under 0.01% of max' : '0% of max';
    }

    const supplyValue = Number(supply);
    const maxValue = Number(maxSupply);
    if (supplyValue === maxValue) return '100% of max';

    const percent = supplyValue / maxValue * 100;
    if (percent >= 1) return `${Math.floor(percent)}% of max`;
    if (percent >= 0.01) return `${percent.toFixed(2)}% of max`;
    if (percent > 0) return 'under 0.01% of max';
    return '0% of max';
}

export function TokenLeaderboards({ data }) {
    const heldRows = rowsFor(data, 'held');
    const boards = [
        {
            id: 'new',
            label: 'New',
            icon: Sparkles,
            title: 'New tokens',
            definition: data?.coins.length === 1
                ? 'Newest registrations.'
                : 'Newest registrations, every chain.',
            rows: rowsFor(data, 'new'),
            columns: [
                ...leadingColumns(), supplyColumn(true), mintedColumn(), registeredColumn(),
            ],
            preview: {
                primary: previewIdentity,
                secondary: (row) => `${chainName(row.coin)}, ${ago(row.block_time)}`,
                value: (row) => amt(row.supply, 2),
            },
        },
        {
            id: 'trending',
            label: 'Trending',
            icon: Flame,
            title: 'Trending tokens',
            definition: 'Most actions naming the token, last 7 days.',
            rows: rowsFor(data, 'trending'),
            columns: [
                ...leadingColumns(),
                {
                    key: 'actions',
                    label: 'Actions, 7 days',
                    width: '23%',
                    numeric: true,
                    render: (row) => (
                        <span className={styles.actionValue}>{sparkline(row)}{int(row.actions)}</span>
                    ),
                },
                supplyColumn(true),
                registeredColumn(true),
            ],
            preview: {
                primary: previewIdentity,
                secondary: (row) => (
                    `${chainName(row.coin)}, ${plural(row.actions, 'action')} in 7 days`
                ),
                value: sparkline,
            },
        },
        {
            id: 'held',
            label: 'Most held',
            icon: Users,
            title: 'Most held tokens',
            definition: 'Ranked by the number of addresses holding a balance today. Bars use a log scale.',
            rows: heldRows,
            columns: [
                ...leadingColumns(),
                {
                    key: 'holders',
                    label: 'Holders',
                    width: '23%',
                    numeric: true,
                    render: (row) => (
                        <LeaderBar
                            value={row.holders}
                            max={heldRows?.[0]?.holders}
                            scale="log"
                            color={chainDescriptor(row.coin).color}
                            label={int(row.holders)}
                        />
                    ),
                },
                supplyColumn(true),
                mintedColumn(),
                registeredColumn(true),
            ],
            preview: {
                primary: previewIdentity,
                secondary: (row) => chainName(row.coin),
                value: (row) => plural(row.holders, 'holder'),
            },
        },
        {
            id: 'dispensed',
            label: 'Most dispensed',
            icon: Store,
            title: 'Most dispensed tokens',
            definition: 'Most valid dispenses of the token, all time.',
            rows: rowsFor(data, 'dispensed'),
            columns: [
                ...leadingColumns(),
                {
                    key: 'dispenses',
                    label: 'Dispenses',
                    width: '18%',
                    numeric: true,
                    render: (row) => int(row.dispenses),
                },
                supplyColumn(true),
                registeredColumn(true),
            ],
            preview: {
                primary: previewIdentity,
                secondary: (row) => chainName(row.coin),
                value: (row) => plural(row.dispenses, 'dispense', 'dispenses'),
            },
        },
        {
            id: 'supply',
            label: 'Largest supply',
            icon: ChartColumn,
            title: 'Largest supply',
            definition: 'Highest current supply.',
            rows: rowsFor(data, 'supply'),
            columns: [
                ...leadingColumns(), supplyColumn(), mintedColumn(), registeredColumn(true),
            ],
            preview: {
                primary: previewIdentity,
                secondary: (row) => chainName(row.coin),
                value: (row) => amt(row.supply, 2),
            },
        },
    ];

    return (
        <div className={styles.root}>
            <Leaderboard
                label="Token leaderboards"
                initialTab="held"
                emptyText="No tokens yet."
                tabs={boards}
                rowKey={(row) => `${row.coin}:${row.tick}`}
            />
        </div>
    );
}
