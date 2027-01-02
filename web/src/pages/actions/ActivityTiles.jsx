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
import { actionIcon } from '../../actions/ActionIcon.jsx';
import { PageLink } from '../../links/FieldLink.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import { ago, int } from '../../parts/format.js';
import { StatCard } from '../../parts/StatCard.jsx';
import { Tag } from '../../parts/Tag.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './activityTiles.module.css';

const {
    Activity, Clock, Hourglass,
} = Lucide;
const DASH = '–';

function TileLabel({ Icon, children }) {
    return (
        <span className={styles.label}>
            <Icon size={14} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function Footer({ children }) {
    return (
        <span className={styles.footer}>
            <Clock size={12} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function TileBody({ children, footer }) {
    return (
        <span className={styles.body}>
            {children}
            <Footer>{footer}</Footer>
        </span>
    );
}

function TotalTile({ total }) {
    const segments = total?.parts.map(({ coin, label, value, color }) => ({
        key: coin,
        label,
        value,
        color,
    })) ?? [];

    return (
        <StatCard
            className={styles.tile}
            label={<TileLabel Icon={Activity}>Total actions</TileLabel>}
            value={total === null ? DASH : int(total.value)}
            sub={(
                <TileBody footer="all time">
                    {total === null ? (
                        <span>Unavailable right now</span>
                    ) : (
                        <>
                            <SegmentBar
                                segments={segments}
                                ariaLabel="Total actions by chain"
                                legend={false}
                            />
                            <span className={styles.parts}>
                                {total.parts.map((part) => (
                                    <span className={styles.part} key={part.coin}>
                                        <span className={styles.chainBadge}>
                                            <ChainBadge
                                                descriptor={chainDescriptor(part.coin)}
                                                size="sm"
                                            />
                                        </span>
                                        <strong>{int(part.value)}</strong>
                                    </span>
                                ))}
                            </span>
                        </>
                    )}
                </TileBody>
            )}
        />
    );
}

function RecentTile({ recent }) {
    const addressLabel = recent?.senders24 === 1 ? 'address' : 'addresses';

    return (
        <StatCard
            className={styles.tile}
            label={<TileLabel Icon={Clock}>Last 24 hours</TileLabel>}
            value={recent === null ? DASH : (
                <span className={styles.valueLine}>
                    <span>{int(recent.h24)}</span>
                    <small>actions</small>
                </span>
            )}
            sub={(
                <TileBody footer="last 24 hours">
                    {recent === null ? (
                        <span>Unavailable right now</span>
                    ) : (
                        <span className={styles.detailLines}>
                            <span>from {int(recent.senders24)} {addressLabel}</span>
                            <span>{int(recent.d7)} in 7 days, {int(recent.d30)} in 30 days</span>
                        </span>
                    )}
                </TileBody>
            )}
        />
    );
}

function LatestTile({ latest }) {
    const Icon = actionIcon(latest);
    return (
        <StatCard
            className={styles.tile}
            label={<TileLabel Icon={Icon}>Latest action</TileLabel>}
            value={latest === null ? 'None yet' : (
                <span className={styles.valueLine}>
                    <Tag>{latest.action}</Tag>
                    <small>{ago(latest.timestamp)}</small>
                </span>
            )}
            sub={(
                <TileBody footer="newest row">
                    {latest === null ? (
                        <span>Unavailable right now</span>
                    ) : (
                        <span className={styles.latestDetail}>
                            <span className={styles.chainBadge}>
                                <ChainBadge descriptor={chainDescriptor(latest.coin)} size="sm" />
                            </span>
                            <span>
                                {latest.label}{' '}
                                <PageLink kind="block" value={latest.block} coin={latest.coin}>
                                    block {int(latest.block)}
                                </PageLink>
                            </span>
                        </span>
                    )}
                </TileBody>
            )}
        />
    );
}

function mempoolDetail(chains) {
    if (chains.length === 1) return `XChain transactions waiting on ${chains[0]}`;
    if (chains.length === 2) {
        return `XChain transactions waiting, ${chains[0]} and ${chains[1]}`;
    }
    if (chains.length === 3) return 'XChain transactions waiting, all three chains';
    return 'XChain transactions waiting';
}

function MempoolTile({ mempool }) {
    const pending = mempool?.pending;
    const value = mempool === null || pending === null ? DASH : (
        <span className={styles.valueLine}>
            <span>{int(pending)}</span>
            <small>pending</small>
        </span>
    );
    let detail = mempoolDetail(mempool?.chains ?? []);
    if (mempool === null) detail = 'Unavailable right now';
    else if (pending === null) detail = 'Mempool count unavailable';

    return (
        <StatCard
            className={styles.tile}
            label={<TileLabel Icon={Hourglass}>Mempool</TileLabel>}
            value={value}
            sub={<TileBody footer="right now"><span>{detail}</span></TileBody>}
        />
    );
}

export function ActivityTiles({
    total = null,
    recent = null,
    latest = null,
    mempool = null,
}) {
    return (
        <section className={styles.tiles} aria-label="Action statistics">
            <TotalTile total={total} />
            <RecentTile recent={recent} />
            <LatestTile latest={latest} />
            <MempoolTile mempool={mempool} />
        </section>
    );
}
