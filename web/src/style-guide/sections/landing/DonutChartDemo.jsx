// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { DonutChart } from '../../../parts/landing/DonutChart.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'DonutChart';
export const order = 410;

const segments = [
    { key: 'open', label: 'Open', value: 3, color: 'var(--xc-success)' },
    { key: 'empty', label: 'Empty', value: 1, color: 'var(--xc-info)' },
    { key: 'invalid', label: 'Invalid', value: 0, color: 'var(--xc-danger-fg)' },
];

export default function DonutChartDemo() {
    return (
        <LiveExample label="DonutChart">
            <DonutChart
                segments={segments}
                centerValue="4"
                centerLabel="dispensers"
                ariaLabel="Dispenser status"
            />
        </LiveExample>
    );
}
