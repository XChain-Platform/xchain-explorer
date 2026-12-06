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

const EMPTY_VALID = Object.freeze({
    rows: 0,
    newest_join: null,
    active_signing_keys: 0,
    latest_deactivation_block: null,
});

const EMPTY_SUMMARY = Object.freeze({
    valid: EMPTY_VALID,
    hub_status: null,
    capabilities: null,
    attestations: null,
});

function LandingRows({ data }) {
    return (
        <>
            <div className={styles.row}>
                <ValidatorSetHealth summary={data} />
                <HubRegistrationCard summary={data} />
            </div>
            <div className={styles.row}>
                <CapabilityCoverageCard summary={data} />
                <AttestationShareCard summary={data} />
            </div>
        </>
    );
}

export function ValidatorsLanding({ data, error }) {
    if (data === null) {
        if (error) {
            return (
                <div className={styles.landing}>
                    <LandingRows data={EMPTY_SUMMARY} />
                </div>
            );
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

    const summary = data.valid == null ? { ...data, valid: EMPTY_VALID } : data;

    return (
        <div className={styles.landing}>
            {hasCounting ? (
                <p className={styles.status}>Some figures are still being counted.</p>
            ) : null}
            <LandingRows data={summary} />
        </div>
    );
}
