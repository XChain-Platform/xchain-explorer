// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { BadgeCheck } from 'lucide-react';
import { int } from '../../parts/format.js';
import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';

const CHART_LABEL = 'Attestation rounds fulfilled against missed';
const MUTED_PARAGRAPH_STYLE = {
    margin: 0,
    color: 'var(--xc-text-muted)',
    fontSize: 'var(--xc-text-xs)',
};

function windowText(attestations) {
    return attestations?.last_updated_block == null
        ? 'all time'
        : `all time, last updated block ${int(attestations.last_updated_block)}`;
}

function reportText(attestations) {
    const slashed = Number(attestations.slashed);
    const quality = attestations.quality_min === attestations.quality_max
        ? ` Quality score ${attestations.quality_min} on every row.`
        : ` Quality score from ${attestations.quality_min} to ${attestations.quality_max}.`;

    return `${int(attestations.validators)} validators reported${
        slashed === 0 ? ', none slashed.' : '.'
    }${quality}`;
}

function MutedParagraph({ children }) {
    return <p style={MUTED_PARAGRAPH_STYLE}>{children}</p>;
}

export function AttestationShareCard({ summary }) {
    const attestations = summary?.attestations ?? null;
    const fulfilled = Number(attestations?.fulfilled ?? 0);
    const missed = Number(attestations?.missed ?? 0);
    const rounds = fulfilled + missed;
    let content;
    let note = null;

    if (attestations === null) {
        content = (
            <MutedParagraph>
                Attestation counters are not available on this chain.
            </MutedParagraph>
        );
    } else if (rounds === 0) {
        content = <MutedParagraph>No attestation rounds recorded yet.</MutedParagraph>;
    } else {
        content = (
            <DonutChart
                ariaLabel={CHART_LABEL}
                centerValue={`${Math.round(fulfilled * 100 / rounds)}%`}
                centerLabel="fulfilled"
                segments={[
                    {
                        key: 'fulfilled',
                        label: 'fulfilled',
                        value: attestations.fulfilled,
                        color: 'var(--xc-success)',
                    },
                    {
                        key: 'missed',
                        label: 'missed',
                        value: attestations.missed,
                        color: 'var(--xc-danger-fg)',
                    },
                    {
                        key: 'slashed',
                        label: 'slashed',
                        value: attestations.slashed,
                        color: 'var(--xc-text-muted)',
                    },
                ]}
            />
        );
        note = reportText(attestations);
    }

    return (
        <LandingCard
            icon={BadgeCheck}
            title="Attestation share"
            window={windowText(attestations)}
            note={note}
        >
            {content}
        </LandingCard>
    );
}
