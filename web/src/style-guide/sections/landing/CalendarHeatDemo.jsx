// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { CalendarHeat } from '../../../parts/landing/CalendarHeat.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'CalendarHeat';
export const order = 110;

const days = [
    { day: '2026-08-27', value: 0 },
    { day: '2026-08-28', value: 1 },
    { day: '2026-08-29', value: 2 },
    { day: '2026-08-30', value: 3 },
    { day: '2026-08-31', value: 4 },
    { day: '2026-09-01', value: 5 },
    { day: '2026-09-02', value: 6 },
];

export default function CalendarHeatDemo() {
    return (
        <LiveExample label="CalendarHeat">
            <CalendarHeat days={days} ariaLabel="Reward days" />
        </LiveExample>
    );
}
