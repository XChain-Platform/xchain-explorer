// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { HandCoins, List, Lock, Timer } from 'lucide-react';
import { int } from '../../parts/format.js';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import styles from './contractFeatures.module.css';

const FEATURES = Object.freeze([
    {
        icon: Timer,
        key: 'cooldown',
        label: 'Cooldown',
        title: 'Deployments with an unstake cooldown',
    },
    {
        icon: HandCoins,
        key: 'owner_withdraw',
        label: 'Owner withdraw',
        title: 'Deployments whose deployer can withdraw from contract custody',
    },
    {
        icon: Lock,
        key: 'stake_rows',
        label: 'Stake rows',
        title: 'Contract stake rows',
    },
]);

export function ContractFeatures({ data }) {
    if (data?.view == null) return null;

    return (
        <LandingCard icon={List} title="Notable features" window="all time">
            <div className={styles.features}>
                {FEATURES.map(({ icon: Icon, key, label, title }) => (
                    <div className={styles.feature} title={title} key={key}>
                        <Icon size={14} aria-hidden="true" />
                        <span>{label}</span>
                        <strong>{int(data.view.features?.[key])}</strong>
                    </div>
                ))}
            </div>
        </LandingCard>
    );
}
