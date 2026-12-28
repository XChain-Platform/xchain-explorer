/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { fiat } from './fiat.js';

const FIAT_STYLE = {
    color: 'var(--xc-text-muted)',
    fontSize: '0.92em',
    fontWeight: 500,
    marginLeft: 8,
};

export function Amount({ amount, unit, coin, priceUsd }) {
    const dollarText = fiat(amount, priceUsd ?? coin?.price?.usd, 'USD', { holding: true });
    const coinText = unit ? `${amount} ${unit}` : String(amount ?? '');

    return (
        <span className="xe-amount">
            <span>{coinText}</span>
            {dollarText ? <span className="xe-fiat" style={FIAT_STYLE}>{dollarText}</span> : null}
        </span>
    );
}
