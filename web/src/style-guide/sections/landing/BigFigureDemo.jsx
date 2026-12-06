// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { BigFigure, LandingCard } from '../../../parts/landing/LandingCard.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'BigFigure';
export const order = 110;

void LandingCard;

export default function BigFigureDemo() {
    return (
        <LiveExample label="BigFigure">
            <BigFigure value="83 of 100" label="days had at least one reward" />
        </LiveExample>
    );
}
