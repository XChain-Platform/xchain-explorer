// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Coins } from 'lucide-react';

import { LandingCard } from '../../../parts/landing/LandingCard.jsx';
import { StatTiles } from '../../../parts/landing/StatTiles.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'LandingCard';
export const order = 120;

export default function LandingCardDemo() {
    return (
        <LiveExample label="LandingCard">
            <LandingCard
                icon={Coins}
                title="Rewards per day"
                window="all 100 full days, UTC"
                note="About 2 rewards on a typical day."
            >
                <StatTiles
                    items={[
                        { key: 'typical', value: 2, label: 'rewards on a typical day' },
                        { key: 'rewarding-days', value: '83 of 100', label: 'rewarding days' },
                    ]}
                    ariaLabel="Reward summary"
                />
            </LandingCard>
        </LiveExample>
    );
}
