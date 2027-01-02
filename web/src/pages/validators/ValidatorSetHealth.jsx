// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { HeartPulse } from 'lucide-react';
import { PageLink } from '../../links/FieldLink.jsx';
import { StatCard } from '../../parts/StatCard.jsx';
import { ago, amt, int } from '../../parts/format.js';
import { BigFigure, LandingCard } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';
import styles from './validatorSetHealth.module.css';

function stateSegments(valid, hubStatus) {
    const active = hubStatus === null
        ? [{
            key: 'active',
            label: 'active',
            value: valid.active_rows,
            color: 'var(--xc-success)',
        }]
        : [
            {
                key: 'hub-active',
                label: 'active, hub active',
                value: hubStatus.active_rows.active,
                color: 'var(--xc-success)',
            },
            {
                key: 'peered',
                label: 'active, peered',
                value: hubStatus.active_rows.peered,
                color: 'var(--xc-brand-blue)',
            },
            {
                key: 'unregistered',
                label: 'active, unregistered',
                value: hubStatus.active_rows.unregistered,
                color: 'var(--xc-warning-text)',
            },
            {
                key: 'other',
                label: 'active, other hub status',
                value: hubStatus.active_rows.other,
                color: 'var(--xc-text-muted)',
            },
        ];

    return [
        ...active,
        {
            key: 'pending',
            label: 'pending',
            value: valid.pending_rows,
            color: 'var(--xc-accent-text)',
        },
        {
            key: 'deactivated',
            label: 'deactivated',
            value: valid.deactivated_rows,
            color: 'var(--xc-text-muted)',
        },
    ];
}

function BlockOf({ block, coin }) {
    return <PageLink kind="block" value={block} coin={coin}>block {int(block)}</PageLink>;
}

function newestJoin(join, coin) {
    if (join === null) return { value: 'none yet', sub: null };

    const relative = ago(join.timestamp);
    const hasAgoSuffix = relative.endsWith(' ago');
    return {
        value: hasAgoSuffix ? relative.slice(0, -4) : relative,
        sub: <>{hasAgoSuffix ? 'ago, ' : ''}<BlockOf block={join.block_index} coin={coin} /></>,
    };
}

export function ValidatorSetHealth({ summary, coin = null }) {
    const valid = summary?.valid ?? null;
    const hubStatus = summary?.hub_status ?? null;
    const isCounting = summary?.counting?.includes('valid') === true;
    const hasValid = valid !== null && !isCounting;
    const join = hasValid ? newestJoin(valid.newest_join, coin) : null;
    const signingKeyLabel = hasValid && valid.active_signing_keys === 1 ? 'key' : 'keys';
    const deactivationSub = hasValid && valid.latest_deactivation_block === null
        ? 'none so far'
        : hasValid ? <>latest at <BlockOf block={valid.latest_deactivation_block} coin={coin} /></> : null;

    return (
        <LandingCard
            className={styles.card}
            icon={HeartPulse}
            title="Validator set health"
            tone="hero"
            window="now"
        >
            {!hasValid ? (
                <p className={styles.empty}>Still counting</p>
            ) : valid.rows === 0 ? (
                <p className={styles.empty}>No validators have staked on this chain yet.</p>
            ) : (
                <>
                    <BigFigure
                        value={`${valid.active_rows} of ${valid.rows}`}
                        label={`valid stake rows are active, held by ${valid.active_signing_keys} signing ${signingKeyLabel}`}
                    />
                    <SegmentBar
                        segments={stateSegments(valid, hubStatus)}
                        ariaLabel="Valid stake rows by state"
                    />
                    <div className={styles.stats}>
                        <StatCard
                            label="Active stake"
                            value={amt(valid.active_stake, 0)}
                            sub={`of ${amt(valid.valid_stake, 0)} valid`}
                        />
                        <StatCard
                            label="Deactivated"
                            value={valid.deactivated_rows}
                            sub={deactivationSub}
                        />
                        <StatCard
                            label="Stake versions"
                            value={`${valid.top_up_rows} v2`}
                            sub={`top-ups; ${valid.new_stake_rows} new stakes are v1`}
                        />
                        <StatCard label="Newest join" value={join.value} sub={join.sub} />
                    </div>
                </>
            )}
        </LandingCard>
    );
}
