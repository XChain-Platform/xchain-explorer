// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { LandingCard } from '../../../parts/landing/LandingCard.jsx';
import { StatTiles } from '../../../parts/landing/StatTiles.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'LandingCard';
export const order = 120;

function ExampleIcon({ size, ...props }) {
    return <svg width={size} height={size} {...props} />;
}

const items = [
    { key: '24h', value: 6, label: 'active, 24 hours' },
    { key: '7d', value: 16, label: 'active, 7 days' },
    { key: '30d', value: 21, label: 'active, 30 days' },
    { key: '90d', value: 86, label: 'active, 90 days' },
];

export default function LandingCardDemo() {
    return (
        <LiveExample label="LandingCard">
            <LandingCard
                icon={ExampleIcon}
                title="Rewards per day"
                window="all 100 full days, UTC"
                note="About 2 rewards on a typical day."
            >
                <StatTiles items={items} ariaLabel="Address activity windows" />
            </LandingCard>
        </LiveExample>
    );
}
