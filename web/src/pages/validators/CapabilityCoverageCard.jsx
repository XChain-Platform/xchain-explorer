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

// Leave these capabilities out of the card for now. Full node comes back when the
// network is open to full node validators: empty this list to show it again.
export const HIDDEN_CAPABILITIES = ['full_node'];

const total = (items, field) => items.reduce((sum, item) => sum + item[field], 0);

// Count the keys that qualify on all shown capabilities and on none of them. The
// API counts both over every capability, so return null where the shown rows and
// those counts leave more than one answer.
export function shownKeyCounts(capabilities, shown) {
    const { keys } = capabilities;
    const qualified = shown.map((item) => item.qualified_keys);
    const sum = total(shown, 'qualified_keys');
    const all = Math.min(...qualified);
    const none = keys - Math.max(...qualified);
    const leastAll = Math.max(capabilities.keys_all_qualified, sum - keys * (shown.length - 1));
    const leastNone = Math.max(capabilities.keys_none_qualified, keys - sum);

    return all === leastAll && none === leastNone ? { all, none } : null;
}

function perKeyNote(capabilities, shown) {
    const counts = shownKeyCounts(capabilities, shown);
    if (counts === null) return null;

    const { all, none } = counts;
    if (all + none === capabilities.keys) {
        return `Per key: ${all} keys qualify on all ${shown.length} capabilities and ${none} keys on none, so coverage is all or nothing today.`;
    }

    return `Per key: ${all} keys qualify on all ${shown.length} capabilities, ${none} on none and the rest on some.`;
}

export function CapabilityCoverageCard({ summary }) {
    const capabilities = summary?.capabilities ?? null;
    const shown = (capabilities?.by_capability ?? [])
        .filter((item) => !HIDDEN_CAPABILITIES.includes(item.capability));
    const rows = total(shown, 'keys');
    let content;
    let note = null;

    if (capabilities === null) {
        content = <p>The hub's capability rows cannot be reached right now.</p>;
    } else if (rows === 0) {
        content = <p>No capability rows yet.</p>;
    } else {
        const items = shown.map((item) => ({
            key: item.capability,
            label: item.capability.replaceAll('_', ' '),
            value: item.qualified_keys,
            max: capabilities.keys,
            sub: `${item.qualified_keys} of ${capabilities.keys} qualified`,
        }));

        content = (
            <>
                <BigFigure
                    value={`${total(shown, 'qualified_keys')} of ${rows}`}
                    label={`capability rows qualified (${capabilities.keys} keys x ${shown.length})`}
                />
                <MeterGrid items={items} />
            </>
        );
        note = perKeyNote(capabilities, shown);
    }

    return (
        <LandingCard icon={Cpu} title="Capability coverage" window="now" note={note}>
            {content}
        </LandingCard>
    );
}
