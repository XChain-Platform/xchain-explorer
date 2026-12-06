// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ChainSplit } from '../../../parts/landing/ChainSplit.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'ChainSplit';
export const order = 30;

const items = [
    { coin: 'TBTC', value: 4200 },
    { coin: 'TLTC', value: 'unavailable' },
    { coin: 'TDOGE', value: 7 },
];

export default function ChainSplitDemo() {
    return (
        <LiveExample label="ChainSplit">
            <ChainSplit items={items} names label="Markets by chain" />
        </LiveExample>
    );
}
