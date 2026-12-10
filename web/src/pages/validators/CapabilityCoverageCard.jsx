// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Cpu } from 'lucide-react';
import { BigFigure, LandingCard } from '../../parts/landing/LandingCard.jsx';
import { MeterGrid } from '../../parts/landing/MeterGrid.jsx';

function perKeyNote(capabilities) {
    const count = capabilities.by_capability.length;
    const all = capabilities.keys_all_qualified;
    const none = capabilities.keys_none_qualified;

    if (all + none === capabilities.keys) {
        return `Per key: ${all} keys qualify on all ${count} capabilities and ${none} keys on none, so coverage is all or nothing today.`;
    }

    return `Per key: ${all} keys qualify on all ${count} capabilities, ${none} on none and the rest on some.`;
}

export function CapabilityCoverageCard({ summary }) {
    const capabilities = summary?.capabilities ?? null;
    let content;
    let note = null;

    if (capabilities === null) {
        content = <p>The hub's capability rows cannot be reached right now.</p>;
    } else if (capabilities.rows === 0) {
        content = <p>No capability rows yet.</p>;
    } else {
        const count = capabilities.by_capability.length;
        const items = capabilities.by_capability.map((item) => ({
            key: item.capability,
            label: item.capability.replaceAll('_', ' '),
            value: item.qualified_keys,
            max: capabilities.keys,
            sub: `${item.qualified_keys} of ${capabilities.keys} qualified`,
        }));

        content = (
            <>
                <BigFigure
                    value={`${capabilities.qualified_rows} of ${capabilities.rows}`}
                    label={`capability rows qualified (${capabilities.keys} keys x ${count})`}
                />
                <MeterGrid items={items} />
            </>
        );
        note = perKeyNote(capabilities);
    }

    return (
        <LandingCard icon={Cpu} title="Capability coverage" window="now" note={note}>
            {content}
        </LandingCard>
    );
}
