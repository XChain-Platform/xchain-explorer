// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Network } from 'lucide-react';

import { DonutChart } from '../../parts/landing/DonutChart.jsx';
import { LandingCard } from '../../parts/landing/LandingCard.jsx';

const CHART_LABEL = 'Valid stake rows by hub registration';
const REGISTRY_NOTE = 'Read from the hub registry merged into each validator row.';

function hubSegments(rows) {
    return [
        { key: 'active', label: 'active', value: rows.active, color: 'var(--xc-success)' },
        { key: 'peered', label: 'peered', value: rows.peered, color: 'var(--xc-brand-blue)' },
        {
            key: 'unregistered',
            label: 'unregistered',
            value: rows.unregistered,
            color: 'var(--xc-text-muted)',
        },
        { key: 'other', label: 'other', value: rows.other, color: 'var(--xc-warning-text)' },
    ];
}

export function HubRegistrationCard({ summary }) {
    const validRows = Number(summary?.valid?.rows) || 0;
    const hubStatus = summary?.hub_status ?? null;
    const note = validRows > 0 && hubStatus !== null ? REGISTRY_NOTE : null;

    let content;
    if (validRows === 0) {
        content = <p>No validators have staked on this chain yet.</p>;
    } else if (hubStatus === null) {
        content = (
            <p>The hub registry cannot be reached right now, so registration is unknown.</p>
        );
    } else {
        content = (
            <DonutChart
                segments={hubSegments(hubStatus.rows)}
                centerValue={`${hubStatus.rows.active}/${validRows}`}
                centerLabel="hub active"
                ariaLabel={CHART_LABEL}
            />
        );
    }

    return (
        <LandingCard icon={Network} title="Hub registration" window="now" note={note}>
            {content}
        </LandingCard>
    );
}
