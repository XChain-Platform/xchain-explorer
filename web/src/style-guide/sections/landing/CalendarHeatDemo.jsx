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
export const order = 120;

const firstDay = new Date('2026-08-27T00:00:00Z');
const days = Array.from({ length: 100 }, (_, index) => {
    const date = new Date(firstDay);
    date.setUTCDate(firstDay.getUTCDate() + index);
    return { day: date.toISOString().slice(0, 10), value: index % 9 };
});

export default function CalendarHeatDemo() {
    return (
        <LiveExample label="CalendarHeat">
            <CalendarHeat days={days} ariaLabel="Reward days" />
        </LiveExample>
    );
}
