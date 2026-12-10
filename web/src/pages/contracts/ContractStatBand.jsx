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
    CircleCheck, FileCode2, Rocket, Users,
} from 'lucide-react';

import { NETWORK_LABELS } from '../../api/networks.js';
import { StatCard } from '../../parts/StatCard.jsx';
import { ago, int } from '../../parts/format.js';
import { ChainSplit } from '../../parts/landing/ChainSplit.jsx';
import { WindowPill } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import styles from './contractStatBand.module.css';

function StatLabel({ icon: Icon, children }) {
    return (
        <span className={styles.label}>
            <Icon size={14} aria-hidden="true" />
            <span>{children}</span>
        </span>
    );
}

function StatSub({ children, window }) {
    return (
        <div className={styles.sub}>
            {children}
            <div className={styles.pill}><WindowPill>{window}</WindowPill></div>
        </div>
    );
}

function statusLine(view) {
    if (view.contracts_total === 0) return 'No deployments yet';

    const entries = (view.by_status || [])
        .filter(({ status }) => status !== 'valid')
        .sort((left, right) => Number(right.count) - Number(left.count));
    if (entries.length === 0) return 'Every deployment is valid';

    const shown = entries
        .slice(0, 2)
        .map(({ count, status }) => `${int(count)} ${status}`)
        .join('; ');
    const remaining = entries.length - 2;
    return remaining > 0 ? `${shown}; ${remaining} more` : shown;
}

function chainItems(counts) {
    return Object.entries(counts || {})
        .filter(([, value]) => value != null)
        .map(([coin, value]) => ({ coin, value }));
}

export function ContractStatBand({ data }) {
    if (data?.view == null) return null;

    const { view } = data;
    const total = Number(view.contracts_total);
    const valid = Number(view.valid_total);
    const other = total - valid;
    const percentage = total === 0 ? null : Math.round(valid / total * 100);
    const isChainView = data.coins?.length === 1;
    const showNetworkTotal = isChainView && data.failed?.length === 0;
    const network = (NETWORK_LABELS[data.network] || data.network || '').toLowerCase();

    return (
        <section className={styles.grid} aria-label="Contract statistics">
            <StatCard
                className={styles.card}
                label={<StatLabel icon={FileCode2}>Contracts deployed</StatLabel>}
                value={int(view.contracts_total)}
                sub={(
                    <StatSub window="all time">
                        {showNetworkTotal ? (
                            <span className={styles.line}>
                                {int(data.network_total)} across {network}
                            </span>
                        ) : null}
                        <ChainSplit
                            items={chainItems(data.counts)}
                            label="Contracts deployed by chain"
                        />
                    </StatSub>
                )}
            />
            <StatCard
                className={styles.card}
                label={<StatLabel icon={CircleCheck}>Valid deployments</StatLabel>}
                value={(
                    <>
                        {int(view.valid_total)}
                        {percentage === null ? null : (
                            <span className={styles.suffix}>
                                {' '}of {int(view.contracts_total)}, {percentage}%
                            </span>
                        )}
                    </>
                )}
                sub={(
                    <StatSub window="all time">
                        <span className={styles.line}>{statusLine(view)}</span>
                        <SegmentBar
                            legend={false}
                            segments={[
                                {
                                    key: 'valid',
                                    label: 'Valid',
                                    value: valid,
                                    color: 'var(--xc-success)',
                                },
                                {
                                    key: 'other',
                                    label: 'Not valid',
                                    value: other,
                                    color: 'var(--xc-danger-fg)',
                                },
                            ]}
                            ariaLabel={`${int(valid)} valid, ${int(other)} not valid`}
                        />
                    </StatSub>
                )}
            />
            <StatCard
                className={styles.card}
                label={<StatLabel icon={Users}>Builders</StatLabel>}
                value={(
                    <>
                        {int(view.deployers)}
                        <span className={styles.suffix}>
                            {' '}{view.deployers === 1 ? 'deployer' : 'deployers'}
                        </span>
                    </>
                )}
                sub={(
                    <StatSub window="all time">
                        <span className={styles.line}>
                            {int(view.code_hashes)} distinct code {view.code_hashes === 1
                                ? 'hash'
                                : 'hashes'}
                            {data.coins?.length > 1 ? ', counted per chain' : ''}
                        </span>
                    </StatSub>
                )}
            />
            <StatCard
                className={styles.card}
                label={<StatLabel icon={Rocket}>Deployed recently</StatLabel>}
                value={(
                    <>
                        {int(view.deploys.d30)}
                        <span className={styles.suffix}> in 30 days</span>
                    </>
                )}
                sub={(
                    <StatSub window="last 30 days">
                        <span className={styles.line}>
                            {view.deploys.newest_time == null
                                ? 'No deployments yet'
                                : `${int(view.deploys.d7)} in the last 7 days; newest ${ago(
                                    view.deploys.newest_time,
                                )}`}
                        </span>
                    </StatSub>
                )}
            />
        </section>
    );
}
