/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - an address's own leg in its history
 *
 * A SEND or AIRDROP with several legs is summarised by its first leg. In the
 * history of addresses that only received one, amount, tick and destination
 * name what THEY got: the sum of their valid legs of the first such leg's
 * token. A row an asked address sent, and every single-leg action, is left as is.
 *
 ********************************************************************/

'use strict';

const MANY_LEG_ACTIONS = new Set(['SEND', 'AIRDROP']);
const BECH32 = /^(bc|tb|bcrt|ltc|tltc|rltc)1[02-9ac-hj-np-z]+$/;

// Exact, except that bech32 reads the same in either case.
function sameAddress(left, right){
    const a = String(left ?? '');
    const b = String(right ?? '');
    if(a === b) return true;
    const low = a.toLowerCase();
    return BECH32.test(low) && low === b.toLowerCase();
}

// True for a summarised row whose leg 0 may belong to some other address.
function isManyLegRow(row){
    return Boolean(row) && MANY_LEG_ACTIONS.has(row.action) && Number(row.details?.leg_count) > 1;
}

// True for a many-leg row that none of the asked addresses sent.
function onlyReceived(row, addresses){
    if(!isManyLegRow(row) || !row.legSender) return false;
    return !addresses.some((address) => sameAddress(row.legSender, address));
}

// What one leg paid the address: an airdrop credit less the fee donated to it in the same row.
function netAmount(util, leg){
    const net = util.isNull(leg.fee) ? leg.amount : util.bcsub(leg.amount, leg.fee, 18);
    return String(util.plainDecimal(net));
}

// The row's details as the receiving `addresses` should read them, as one row.
function ownDetails(util, row, legs, addresses){
    const asked = (other) => addresses.some((address) => sameAddress(other, address));
    const own = legs.filter((leg) => Number(leg.action_index) === Number(row.action_index) && asked(leg.address))
        .map((leg) => ({ ...leg, amount: netAmount(util, leg) }))
        .filter((leg) => !util.bcnum(leg.amount).isZero());
    const details = { ...row.details };
    if(!own.length){
        // Nothing valid reached these addresses, so no figure is theirs.
        delete details.amount;
        if(!asked(details.destination)) delete details.destination;
        return details;
    }
    const tick = own[0].tick;
    const amounts = own.filter((leg) => leg.tick === tick).map((leg) => leg.amount);
    details.tick = tick;
    details.amount = amounts.reduce((sum, amount) => String(util.plainDecimal(util.bcadd(sum, amount, 18))));
    details.destination = own[0].address;
    return details;
}

// Restate every many-leg row only received by `addresses`, with one read for all of them.
async function applyOwnLegs(db, config, rows, addresses){
    const paid = rows.filter((row) => onlyReceived(row, addresses));
    if(!paid.length) return rows;
    const indexes = (action) => paid.filter((row) => row.action === action).map((row) => Number(row.action_index));
    const legs = await db.getOwnLegs(config, indexes('SEND'), indexes('AIRDROP'), addresses);
    for(const row of paid) row.details = ownDetails(db.util, row, legs, addresses);
    return rows;
}

module.exports = { isManyLegRow, ownDetails, applyOwnLegs };
