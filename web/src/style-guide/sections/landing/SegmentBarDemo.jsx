// Copyright © 2025–2026 Dankest, LLC
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { SegmentBar } from '../../../parts/landing/SegmentBar.jsx';
import { LiveExample } from '../../kit.jsx';

export const title = 'SegmentBar';
export const order = 420;

const segments = [
    { key: 'open', label: 'Open', value: 3, color: 'var(--xc-success)' },
    { key: 'empty', label: 'Empty', value: 1, color: 'var(--xc-info)' },
    { key: 'invalid', label: 'Invalid', value: 0, color: 'var(--xc-danger-fg)' },
];

export default function SegmentBarDemo() {
    return (
        <LiveExample label="SegmentBar">
            <SegmentBar segments={segments} ariaLabel="Network status" />
        </LiveExample>
    );
}
