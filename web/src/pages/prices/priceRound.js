// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useState } from 'react';
import { readRound } from './priceLanding.js';

// Long enough that a normal read never flashes a placeholder, short enough not to be felt
const PRICE_WAIT_MS = 250;

export function readPriceRound(request) {
    return request.then(readRound).catch(() => null);
}

// Return the round if it has arrived, else hand its promise to usePriceRound, so
// a slow price never holds the page back. Call it once the page's own reads end.
export async function arrivedRound(roundRead) {
    const waiting = {};
    const round = await Promise.race([
        roundRead,
        new Promise((resolve) => { setTimeout(resolve, PRICE_WAIT_MS, waiting); }),
    ]);
    return round === waiting
        ? { priceRound: null, pricePending: roundRead }
        : { priceRound: round };
}

export function usePriceRound({ priceRound = null, pricePending = null }) {
    const [late, setLate] = useState(null);
    useEffect(() => {
        if (!pricePending) return undefined;
        let active = true;
        pricePending.then((round) => {
            if (active) setLate({ pricePending, round });
        });
        return () => { active = false; };
    }, [pricePending]);

    if (!pricePending) return { priceRound, priceLoading: false };
    return late?.pricePending === pricePending
        ? { priceRound: late.round, priceLoading: false }
        : { priceRound: null, priceLoading: true };
}
