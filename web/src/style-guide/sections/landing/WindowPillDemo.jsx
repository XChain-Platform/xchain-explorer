// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { WindowPill } from '../../../parts/landing/LandingCard.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'WindowPill';
export const order = 70;

export default function WindowPillDemo() {
    return (
        <LiveExample label="WindowPill">
            <WindowPill>last 24 h</WindowPill>
        </LiveExample>
    );
}
