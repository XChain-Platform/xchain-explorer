// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { Handshake } from 'lucide-react';
import { int } from '../../parts/format.js';
import { BigFigure, LandingCard } from '../../parts/landing/LandingCard.jsx';
import { SegmentBar } from '../../parts/landing/SegmentBar.jsx';

const MUTED_LINE_STYLE = {
    margin: 0,
    color: 'var(--xc-text-muted)',
};

const token = (role) => `var(--xc-${role})`;

const MATCH_SEGMENTS = [
    ['instant_settled', 'instant, settled', 'var(--xc-success)'],
    ['coinpay_settled', 'coinpay, settled', token('info')],
    ['coinpay_waiting', 'coinpay, waiting for payment', token('warning')],
    ['coinpay_expired', 'coinpay, expired unpaid', 'var(--xc-danger-fg)'],
    ['other', 'other', 'var(--xc-text-muted)'],
];

function MatchesSettledCard({ data }) {
    let body;

    if (data === null) {
        body = <p style={MUTED_LINE_STYLE} aria-busy="true">Loading</p>;
    } else {
        const { matches } = data;
        const segments = MATCH_SEGMENTS.map(([key, label, color]) => ({
            key,
            label,
            color,
            value: matches[key],
        }));

        body = (
            <>
                <BigFigure
                    value={int(matches.total)}
                    label={matches.total === 1 ? 'match' : 'matches'}
                />
                {matches.total === 0 ? (
                    <p style={MUTED_LINE_STYLE}>No order has matched yet.</p>
                ) : (
                    <SegmentBar segments={segments} ariaLabel="How matches settled" />
                )}
            </>
        );
    }

    return (
        <LandingCard icon={Handshake} title="How matches settled" window="all time">
            {body}
        </LandingCard>
    );
}

export { MatchesSettledCard };
