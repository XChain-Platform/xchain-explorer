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
    Activity, CircleCheck, FileCode2, Fuel,
} from 'lucide-react';
import { StatCard } from '../../parts/StatCard.jsx';
import { PageLink } from '../../links/FieldLink.jsx';
import { ago, int } from '../../parts/format.js';
import { ChainSplit } from '../../parts/landing/ChainSplit.jsx';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import styles from './executionTiles.module.css';

function TileLabel({ icon: Icon, children }) {
    return (
        <span className={styles.label}>
            <Icon size={14} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function TileSub({ window, children }) {
    return (
        <div className={styles.sub}>
            {children}
            <div className={styles.footer}>
                <WindowPill>{window}</WindowPill>
            </div>
        </div>
    );
}

function UnavailableSub({ window }) {
    return <TileSub window={window}>Unavailable right now</TileSub>;
}

function groupedGas(value) {
    return BigInt(value).toLocaleString('en-US');
}

function callerText(callers) {
    return `${int(callers)} distinct ${callers === 1 ? 'caller' : 'callers'}`;
}

function gasDetails(gas, coin) {
    const callers = callerText(gas.callers);
    if (gas.largest === null) return callers;

    const largest = gas.largest;
    const contract = largest.contractName || `contract ${int(largest.contractIndex)}`;
    const chain = coin === null && largest.chainLabel ? `, ${largest.chainLabel}` : '';
    const method = largest.method === null ? '' : `${largest.method} on `;
    return (
        <>
            largest {groupedGas(largest.gasUsed)} ({method}
            <PageLink kind="contract" value={largest.contractIndex} coin={largest.coin}>{contract}</PageLink>
            {chain}); {callers}
        </>
    );
}

export function ExecutionTiles({ coin, chains, total, recent, status, gas }) {
    const totalAvailable = total !== null && total.value !== null;
    const chainItems = (chains ?? [])
        .filter((chain) => chain.total !== null)
        .map((chain) => ({ coin: chain.coin, value: chain.total }));

    return (
        <section className={styles.grid} aria-label="Execution statistics">
            <StatCard
                className={styles.tile}
                label={<TileLabel icon={FileCode2}>Executions</TileLabel>}
                value={totalAvailable ? int(total.value) : int(null)}
                sub={totalAvailable ? (
                    <TileSub window="all time">
                        <span>
                            {coin === null
                                ? `across ${total.networkLabel}`
                                : `${int(total.networkTotal)} across ${total.networkLabel}`}
                        </span>
                        <ChainSplit
                            items={chainItems}
                            names={false}
                            label="Executions by chain"
                        />
                    </TileSub>
                ) : <UnavailableSub window="all time" />}
            />
            <StatCard
                className={styles.tile}
                label={<TileLabel icon={Activity}>Last 24 hours</TileLabel>}
                value={recent === null ? int(null) : (
                    <span className={styles.value}>
                        <span>{int(recent.h24)}</span>
                        <small>{recent.h24 === 1 ? 'call' : 'calls'}</small>
                    </span>
                )}
                sub={recent === null ? <UnavailableSub window="last 24 hours" /> : (
                    <TileSub window="last 24 hours">
                        <span>
                            {recent.newestTime === null
                                ? 'No executions yet'
                                : `newest ${ago(recent.newestTime)}; ${int(recent.d30)} in the last 30 days`}
                        </span>
                    </TileSub>
                )}
            />
            <StatCard
                className={styles.tile}
                label={<TileLabel icon={CircleCheck}>Success rate</TileLabel>}
                value={status === null || status.total === 0 ? int(null) : (
                    <span className={styles.value}>
                        <span>{status.rate}%</span>
                        <small>{int(status.valid)} of {int(status.total)} valid</small>
                    </span>
                )}
                sub={status === null ? <UnavailableSub window="all time" /> : (
                    <TileSub window="all time">
                        {status.total === 0 ? <span>No executions yet</span> : (
                            <SegmentBar
                                segments={status.segments}
                                ariaLabel="Executions by outcome"
                                legend
                            />
                        )}
                    </TileSub>
                )}
            />
            <StatCard
                className={styles.tile}
                label={<TileLabel icon={Fuel}>Gas used</TileLabel>}
                value={gas === null ? int(null) : groupedGas(gas.total)}
                sub={gas === null ? <UnavailableSub window="all time" /> : (
                    <TileSub window="all time">
                        <span>{gasDetails(gas, coin)}</span>
                    </TileSub>
                )}
            />
        </section>
    );
}
