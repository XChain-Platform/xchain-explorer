// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { AmountOf } from '../../links/FieldLink.jsx';
import { amt } from '../../parts/format.js';

/** What a dispenser gives and what it costs, each token as a link on its own chain. */
export function Lot({ row }) {
    const common = { record: row, coin: row.coin };
    return (
        <>
            <AmountOf
                {...common}
                amount={row.give_ownership ? 'Ownership of' : amt(row.give_amount)}
                tickKey="give_tick"
                coinKey="give_coin"
            />
            {' for '}
            {row.fiat
                ? `${amt(row.fiat_amount)} ${row.fiat}`
                : <AmountOf {...common} amount={amt(row.get_amount)} tickKey="get_tick" coinKey="get_coin" />}
        </>
    );
}
