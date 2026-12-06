// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { BadgeCheck, Cpu, HeartPulse, Network } from 'lucide-react';

import { LandingCard } from '../../parts/landing/LandingCard.jsx';
import { AttestationShareCard } from './AttestationShareCard.jsx';
import { CapabilityCoverageCard } from './CapabilityCoverageCard.jsx';
import { HubRegistrationCard } from './HubRegistrationCard.jsx';
import { ValidatorSetHealth } from './ValidatorSetHealth.jsx';
import styles from './validatorsLanding.module.css';

const EMPTY_SUMMARY = Object.freeze({
    valid: null,
    hub_status: null,
    capabilities: null,
    attestations: null,
});

function CountingCard({ icon, title, window = 'now', tone = 'plain' }) {
    return (
        <LandingCard icon={icon} title={title} window={window} tone={tone}>
            <p className={styles.status}>Still counting</p>
        </LandingCard>
    );
}

function isCounting(data, section) {
    return data[section] === null
        || data[section] === undefined
        || data.counting?.includes(section) === true;
}

function LandingRows({ data }) {
    return (
        <>
            <div className={styles.row}>
                {isCounting(data, 'valid') ? (
                    <CountingCard
                        icon={HeartPulse}
                        title="Validator set health"
                        tone="hero"
                    />
                ) : <ValidatorSetHealth summary={data} />}
                {isCounting(data, 'hub_status') ? (
                    <CountingCard icon={Network} title="Hub registration" />
                ) : <HubRegistrationCard summary={data} />}
            </div>
            <div className={styles.row}>
                {isCounting(data, 'capabilities') ? (
                    <CountingCard icon={Cpu} title="Capability coverage" />
                ) : <CapabilityCoverageCard summary={data} />}
                {isCounting(data, 'attestations') ? (
                    <CountingCard
                        icon={BadgeCheck}
                        title="Attestation share"
                        window="all time"
                    />
                ) : <AttestationShareCard summary={data} />}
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

    return (
        <div className={styles.landing}>
            {hasCounting ? (
                <p className={styles.status}>Some figures are still being counted.</p>
            ) : null}
            <LandingRows data={data} />
        </div>
    );
}
