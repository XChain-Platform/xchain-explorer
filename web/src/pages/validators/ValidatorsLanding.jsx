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

import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { AttestationShareCard } from './AttestationShareCard.jsx';
import { CapabilityCoverageCard } from './CapabilityCoverageCard.jsx';
import { HubRegistrationCard } from './HubRegistrationCard.jsx';
import { ValidatorSetHealth } from './ValidatorSetHealth.jsx';
import styles from './validatorsLanding.module.css';

function LandingRows({ data, coin }) {
    return (
        <>
            <div className={styles.row}>
                <ValidatorSetHealth summary={data} coin={coin} />
                <HubRegistrationCard summary={data} />
            </div>
            <div className={styles.row}>
                <CapabilityCoverageCard summary={data} />
                <AttestationShareCard summary={data} />
            </div>
        </>
    );
}

export function ValidatorsLanding({ data, error, coin }) {
    if (data === null) {
        if (error) {
            return <p className={styles.status}>Still counting</p>;
        }
        return (
            <p className={styles.status}>Loading validator set health...</p>
        );
    }

    const hasCounting = Array.isArray(data.counting) && data.counting.length > 0;
    if (data.stake_rows?.rows === 0 && !hasCounting) {
        return (
            <LandingCard icon={HeartPulse} title="Validator set health">
                <p>No stakes recorded on this chain yet.</p>
            </LandingCard>
        );
    }

    return (
        <div className={styles.landing}>
            {hasCounting ? (
                <p className={styles.status}>Some figures are still being counted.</p>
            ) : null}
            <LandingRows data={data} coin={coin} />
        </div>
    );
}
