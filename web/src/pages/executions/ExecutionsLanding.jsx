// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Children, cloneElement } from 'react';
import {
    Activity, CircleCheck, FileCode2, Flame, Fuel,
} from 'lucide-react';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { BusiestMethodsCard } from './BusiestMethodsCard.jsx';
import { ExecutionTiles } from './ExecutionTiles.jsx';
import { loadExecutionsLanding } from './executionsLandingData.js';
import styles from './executionsLanding.module.css';

const MUTED = { color: 'var(--xc-text-muted)' };

const TILE_DEFINITIONS = Object.freeze([
    Object.freeze({ keys: ['total'], label: 'Executions', icon: FileCode2 }),
    Object.freeze({ keys: ['recent'], label: 'Last 24 hours', icon: Activity }),
    Object.freeze({ keys: ['status', 'by_status'], label: 'Success rate', icon: CircleCheck }),
    Object.freeze({ keys: ['gas', 'callers'], label: 'Gas used', icon: Fuel }),
]);

function isCounting(data, keys) {
    const counting = Array.isArray(data?.counting) ? data.counting : [];
    if (keys[0] === 'total' && typeof data?.total?.value !== 'number') return true;
    return data?.[keys[0]] == null || keys.some((key) => counting.includes(key));
}

function TileLabel({ icon: Icon, children }) {
    return (
        <span className={styles.tileLabel}>
            <Icon size={14} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function LoadingTiles() {
    return (
        <section
            className={styles.tiles}
            aria-label="Execution statistics"
            aria-busy="true"
        >
            {TILE_DEFINITIONS.map(({ icon, label }) => (
                <StatCard
                    className={styles.stateTile}
                    key={label}
                    label={<TileLabel icon={icon}>{label}</TileLabel>}
                    value={<small style={MUTED}>Loading</small>}
                />
            ))}
        </section>
    );
}

function CountingTile({ icon, label }) {
    return (
        <StatCard
            className={styles.stateTile}
            label={<TileLabel icon={icon}>{label}</TileLabel>}
            value={<small style={MUTED}>Still counting</small>}
        />
    );
}

function ExecutionStatTiles({ data, network, coin }) {
    const pending = TILE_DEFINITIONS.map(({ keys }) => isCounting(data, keys));
    if (!pending.some(Boolean)) {
        return (
            <ExecutionTiles
                network={network}
                coin={coin}
                chains={data.chains}
                total={data.total}
                recent={data.recent}
                status={data.status}
                gas={data.gas}
            />
        );
    }

    const tiles = ExecutionTiles({
        network,
        coin,
        chains: data.chains,
        total: data.total ?? { value: 0, networkTotal: 0, networkLabel: network },
        recent: data.recent ?? { h24: 0, d30: 0, newestTime: null },
        status: data.status ?? { total: 0, valid: 0, rate: null, segments: [] },
        gas: data.gas ?? { total: '0', largest: null, callers: 0 },
    });
    const cards = Children.toArray(tiles.props.children).map((card, index) => {
        if (!pending[index]) return card;
        const { icon, label } = TILE_DEFINITIONS[index];
        return <CountingTile icon={icon} label={label} key={label} />;
    });

    return cloneElement(tiles, {}, cards);
}

function chainNames(names) {
    return new Intl.ListFormat('en-US').format(names);
}

export function Body({ data, error, network, coin }) {
    if (error) {
        return (
            <small style={MUTED}>
                Execution figures are unavailable right now.
            </small>
        );
    }
    if (data === null) return <LoadingTiles />;

    const methodsCounting = isCounting(data, ['methods', 'constructor_calls']);

    return (
        <div className={styles.body}>
            <ExecutionStatTiles data={data} network={network} coin={coin} />
            {methodsCounting ? (
                <LandingCard icon={Flame} title="Busiest methods" window="all time">
                    <small style={MUTED}>Still counting</small>
                </LandingCard>
            ) : <BusiestMethodsCard methods={data.methods} />}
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
    if (
        data === null
        || data.unavailable.length > 0
        || typeof data.total?.value !== 'number'
    ) {
        return fallback;
    }
    return `${data.total.value.toLocaleString('en-US')} executions, newest first${everyChain}`;
}

export const executionsLanding = Object.freeze({
    load: ({ client, network, coin, coins }) => loadExecutionsLanding({
        client,
        network,
        coin,
        coins,
    }),
    Body,
    listTitle: 'All executions',
    listSub,
});
