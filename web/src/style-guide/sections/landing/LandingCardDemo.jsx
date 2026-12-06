// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { LandingCard } from '../../../parts/landing/LandingCard.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'LandingCard';
export const order = 110;

function TestIcon({ size, ...props }) {
    return <svg data-testid="title-icon" width={size} height={size} {...props} />;
}

export default function LandingCardDemo() {
    return (
        <LiveExample label="LandingCard">
            <LandingCard
                icon={TestIcon}
                title="Rewards per day"
                window="all 100 full days, UTC"
                note="About 2 rewards on a typical day."
            >
                <div>Chart content</div>
            </LandingCard>
        </LiveExample>
    );
}
