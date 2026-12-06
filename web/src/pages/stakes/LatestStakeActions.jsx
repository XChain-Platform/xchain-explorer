// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { History } from 'lucide-react';
import { addressHref } from '../../lists/addressHref.js';
import { Tag } from '../../parts/Tag.jsx';
import { ago, amt, int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './latestStakeActions.module.css';

function blockHref(coin, blockIndex) {
    return `/${encodeURIComponent(coin)}/block/${encodeURIComponent(blockIndex)}`;
}

function Identity({ action }) {
    return (
        <div className={styles.identity}>
            <span className={styles.chain}>
                <ChainBadge descriptor={chainDescriptor(action.coin)} size="sm" />
            </span>
            <a className={styles.address} href={addressHref(action.source, action.coin)}>
                <AddressText address={action.source} size="sm" />
            </a>
            <Tag ok={action.status === 'valid'}>{action.status}</Tag>
        </div>
    );
}

function Values({ children }) {
    return <dl className={styles.values}>{children}</dl>;
}

function Value({ label, children }) {
    return (
        <>
            <dt>{label}</dt>
            <dd>{children}</dd>
        </>
    );
}

function Stake({ action }) {
    return (
        <section className={styles.action}>
            <h4 className={styles.heading}>Stake, {ago(action.timestamp)}</h4>
            <Identity action={action} />
            <Values>
                <Value label="Amount">{amt(action.amount)}</Value>
                <Value label="Block">
                    <a href={blockHref(action.coin, action.block_index)}>
                        {int(action.block_index)}
                    </a>
                </Value>
            </Values>
        </section>
    );
}

function Unstake({ action }) {
    const ended = action.tip != null
        && Number(action.cooldown_end_block) <= Number(action.tip);
    const cooldown = <>block {int(action.cooldown_end_block)}</>;

    return (
        <section className={styles.action}>
            <h4 className={styles.heading}>Unstake, {ago(action.timestamp)}</h4>
            <Identity action={action} />
            <Values>
                <Value label="Amount">{amt(action.amount)}</Value>
                <Value label={ended ? 'Cooldown ended' : 'Cooldown ends'}>
                    {ended ? (
                        <a href={blockHref(action.coin, action.cooldown_end_block)}>
                            {cooldown}
                        </a>
                    ) : cooldown}
                </Value>
            </Values>
        </section>
    );
}

export function LatestStakeActions({ stake, unstake, loading = false }) {
    return (
        <LandingCard icon={History} title="Latest actions" window="newest of each">
            {loading ? (
                <p className={styles.muted} aria-busy="true">Loading</p>
            ) : (
                <div className={styles.actions}>
                    {stake ? <Stake action={stake} /> : (
                        <p className={styles.muted}>No stake yet.</p>
                    )}
                    {unstake ? <Unstake action={unstake} /> : (
                        <p className={styles.muted}>No unstake yet.</p>
                    )}
                </div>
            )}
        </LandingCard>
    );
}
