// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AreaChart } from '../../../parts/landing/AreaChart.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'AreaChart';
export const order = 100;

const rising = [
    { t: '2026-01-01', value: 10 },
    { t: '2026-01-02', value: 20 },
    { t: '2026-01-03', value: 30 },
];

export default function AreaChartDemo() {
    return (
        <LiveExample label="AreaChart">
            <AreaChart
                points={rising}
                ariaLabel="Growth"
                formatValue={(value) => `$${value}`}
            />
        </LiveExample>
    );
}
