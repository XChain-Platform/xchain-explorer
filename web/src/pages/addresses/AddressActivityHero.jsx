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
import { useState } from 'react';
import { Users } from 'lucide-react';
import { baseOf, CHAIN_LABELS } from '../../api/networks.js';
import { ago, int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import { SquareGrid, squareGridLayout } from '../../parts/landing/SquareGrid.jsx';
import { StatTiles } from '../../parts/landing/StatTiles.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './addressActivityHero.module.css';

const WINDOWS = Object.freeze([
    { key: 'h24', words: '24 hours' },
    { key: 'd7', words: '7 days' },
    { key: 'd30', words: '30 days' },
    { key: 'd90', words: '90 days' },
]);

function chainName(coin) {
    return CHAIN_LABELS[baseOf(coin)] ?? coin;
}

function firstActionDate(timestamp) {
    if (timestamp == null) return null;
    const value = new Date(Number(timestamp) * 1000);
    if (!Number.isFinite(value.getTime())) return null;
    const monthAndDay = value.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    });
    const year = value.getUTCFullYear();
    return year === new Date().getUTCFullYear() ? monthAndDay : `${monthAndDay}, ${year}`;
}

function cardNote(data) {
    const firstAction = firstActionDate(data?.first_action_time);
    return `Distinct addresses that sent at least one action${
        firstAction ? `, since the first action on ${firstAction}` : ''
    }. Holders that never sent are not counted yet.`;
}

function ChainActivity({ chain, windowKey, windowWords }) {
    const name = chainName(chain.coin);
    if (chain.failed) {
        return (
            <div className={styles.chainRow}>
                <div className={styles.chainHeading}>
                    <span className={styles.chainName}>
                        <ChainBadge descriptor={chainDescriptor(chain.coin)} size="sm" />
                        <strong>{name}</strong>
                    </span>
                </div>
                <p className={styles.chainDetail}>Figures for {name} are not available right now.</p>
            </div>
        );
    }

    const active = Number(chain.active?.[windowKey] ?? 0);
    const used = Number(chain.used_total ?? 0);
    let detail;
    if (used === 0) {
        detail = 'No address has acted on this chain yet.';
    } else if (active === 0) {
        detail = `No address acted in ${windowWords}`;
        if (chain.last_action_time != null) detail += `; last action ${ago(chain.last_action_time)}`;
    } else {
        detail = `${Math.round(active / used * 100)} percent of used addresses`;
    }

    return (
        <div className={styles.chainRow}>
            <div className={styles.chainHeading}>
                <span className={styles.chainName}>
                    <ChainBadge descriptor={chainDescriptor(chain.coin)} size="sm" />
                    <strong>{name}</strong>
                </span>
                <span className={styles.chainCount}>
                    <strong>{int(active)}</strong> of {int(used)} active
                </span>
            </div>
            <SegmentBar
                legend={false}
                ariaLabel={`${name}: ${int(active)} of ${int(used)} used addresses active`}
                segments={[
                    {
                        key: 'active',
                        label: 'active',
                        value: active,
                        color: chainDescriptor(chain.coin).color,
                    },
                    {
                        key: 'rest',
                        label: 'not active',
                        value: Math.max(0, used - active),
                        color: 'var(--xc-border)',
                    },
                ]}
            />
            <p className={styles.chainDetail}>{detail}</p>
        </div>
    );
}

export function AddressActivityHero({ data }) {
    const [windowKey, setWindowKey] = useState('d30');
    const windowWords = WINDOWS.find(({ key }) => key === windowKey).words;
    const cardWindow = `last ${windowWords} against all time`;

    if (data === null) {
        return (
            <LandingCard icon={Users} title="Active versus total" tone="hero" window={cardWindow}>
                <p className={styles.state} aria-busy="true">Loading address activity</p>
            </LandingCard>
        );
    }

    if (data.used_total == null) {
        return (
            <LandingCard
                icon={Users}
                title="Active versus total"
                tone="hero"
                window={cardWindow}
                note={cardNote(data)}
            >
                <p className={styles.state}>Address activity is not available right now.</p>
            </LandingCard>
        );
    }

    if (Number(data.used_total) === 0) {
        return (
            <LandingCard
                icon={Users}
                title="Active versus total"
                tone="hero"
                window={cardWindow}
                note={cardNote(data)}
            >
                <p className={styles.state}>No address has sent an action yet.</p>
            </LandingCard>
        );
    }

    const active = Number(data.active?.[windowKey] ?? 0);
    const used = Number(data.used_total);
    const segments = data.chains
        .filter((chain) => !chain.failed)
        .map((chain) => ({
            key: chain.coin,
            value: Number(chain.active?.[windowKey] ?? 0),
            color: chainDescriptor(chain.coin).color,
        }));
    const { perSquare } = squareGridLayout(used, segments);
    const tiles = WINDOWS.map(({ key, words }) => ({
        key,
        value: int(data.active?.[key] ?? 0),
        label: `active, ${words}`,
    }));

    return (
        <LandingCard
            icon={Users}
            title="Active versus total"
            tone="hero"
            window={cardWindow}
            note={cardNote(data)}
        >
            <div className={styles.layout}>
                <div className={styles.summary}>
                    <div className={styles.figure}>
                        <strong>{int(active)}</strong>
                        <span>of {int(used)}</span>
                    </div>
                    <p className={styles.figureLabel}>
                        addresses acted in the last {windowWords}
                    </p>
                    <SquareGrid
                        total={used}
                        segments={segments}
                        label={`${int(active)} of ${int(used)} used addresses acted in the last ${windowWords}`}
                    />
                    <p className={styles.caption}>
                        One square per {perSquare > 1 ? `${int(perSquare)} ` : ''}used address{perSquare > 1 ? 'es' : ''}; lit squares acted in the last {windowWords}.
                    </p>
                </div>
                <div className={styles.breakdown}>
                    <StatTiles
                        items={tiles}
                        selectedKey={windowKey}
                        onSelect={setWindowKey}
                        ariaLabel="Activity window"
                    />
                    {data.chains.length > 1 ? (
                        <div className={styles.chains}>
                            {data.chains.map((chain) => (
                                <ChainActivity
                                    chain={chain}
                                    key={chain.coin}
                                    windowKey={windowKey}
                                    windowWords={windowWords}
                                />
                            ))}
                        </div>
                    ) : null}
                </div>
            </div>
        </LandingCard>
    );
}
