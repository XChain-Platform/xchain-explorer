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
 * XChain Explorer - the per-page passes getData runs over its rows
 *
 * One part of src/db/query_sql.js: the three list methods whose page carries a
 * column no single SQL statement produces. Each pass is one batched read for the
 * whole page (never a query per row) folded onto the rows in place, which is why
 * they run here rather than inside the reader: those methods return SQL, not
 * rows.
 *
 * Plain functions, not a class body: they take the Database as `db` and nothing
 * here reaches Database.prototype.
 *
 ********************************************************************/

'use strict';

const { TERMINAL_OFFER_STATUSES, applyActionStatusReason } = require('../../action-detail/shared.js');
const { attachOwnerWithdrawRows, resolveContractNetwork } = require('../../contract/owner_withdraw.js');
const { redactConfigValue } = require('./passes/config_redaction.js');

// A dispenser list lane with no escrow leaves a client listing
// dispensers unable to say how full any of them is, so give_escrow
// comes back with the row and the live remainder is derived here
// through the same shared method the per-action detail path uses (one
// batched pass for the whole page, not a query per row).
//
// The escrow, lifecycle and terminal-rule half is dispenserLifecyclePass, which the
// WebSocket dispenser snapshot (getDispenserInfo) runs as well, so the live feed
// and /dispensers report the same status and remaining for one dispenser.
async function dispenserLifecyclePass(db, config, data){
    let idxs   = data.map((r) => r.action_index);
    let [escrow, status] = await Promise.all([
        db.getDispenserEscrowBatch(config, idxs),
        db.getDispenserCurrentStatusBatch(config, idxs)
    ]);
    // The row's own `status` is the CREATE action's validity and never
    // moves off 'valid', so a listing could not tell an open dispenser
    // from a cancelled one - and the escrow arithmetic above only nets
    // out fills, so a cancelled/expired dispenser (escrow refunded by
    // the terminal action) kept listing its full balance. Serve the
    // lifecycle beside the validity under the same `current_status` key
    // the detail path uses, and apply the detail path's terminal rule.
    for(let row of data){
        let entry = escrow[String(row.action_index)];
        row.escrow_remaining = (entry) ? entry.escrow_remaining : null;
        row.current_status   = status[String(row.action_index)] || null;
        if(TERMINAL_OFFER_STATUSES.includes(String(row.current_status)))
            row.escrow_remaining = '0';
    }
}

async function dispenserPass(db, config, data){
    await dispenserLifecyclePass(db, config, data);
    // Price availability uses the lifecycle resolved above, so only a fiat-priced
    // dispenser that still takes payments can be marked stale.
    let priceStale = await db.getDispenserPriceStaleBatch(config, data);
    for(let row of data)
        row.price_stale = priceStale[String(row.action_index)] === true;
    let limits = await db.getDispenserLimitsBatch(config, data);
    let closing = await db.getDispenserClosingBatch(config, data);
    for(let row of data){
        let entry = limits[String(row.action_index)];
        row.current_expiration = (entry) ? entry.expiration : null;
        row.payment_limits     = (entry) ? entry.limits : null;
        row.closing            = closing[String(row.action_index)] ?? null;
    }
}

function dispensePass(data){
    for(let row of data)
        applyActionStatusReason(row);
}

// Contract list rows carry the same identity shape the single-contract route
// serves: three flat meta_* columns plus the parsed `meta` object, and the
// derived owner_withdraw flag, which reads meta_json before it is parsed away.
// Done here rather than in getContracts because that method returns SQL, not rows.
async function contractPass(db, config, data){
    let network = await resolveContractNetwork(db, config);
    await attachOwnerWithdrawRows(db, config, data, network);
    for(let row of data)
        db.attachContractMeta(row);
}

// /validators stays the ONE validator table (no second federation-registry
// page), so every on-chain active-set row also carries the hub registry's view of
// the same signing pubkey: network addr, served chains, registration status. One
// registry read serves the whole page, not a lookup per row. A pubkey the hub does
// not list is 'unregistered'; a deployment with no reachable hub registry leaves
// all three null, which the page renders as unknown rather than as unregistered.
async function validatorPass(db, config, data){
    let registry = await db.getFederationRegistry(config);
    for(let row of data){
        let entry = (registry && !db.util.isNull(row.signing_pubkey))
            ? registry[String(row.signing_pubkey).toLowerCase()]
            : null;
        row.hub_addr   = (entry) ? entry.addr   : null;
        row.hub_chains = (entry) ? entry.chains : null;
        row.hub_status = (entry) ? entry.status : (registry ? 'unregistered' : null);
    }
}

// give_remaining is DECIMAL(65,18) arithmetic; serve it in the stored amounts' form.
function orderPass(db, data){
    for(let row of data)
        if(!db.util.isNull(row.give_remaining))
            row.give_remaining = db.trimAmountTail(row.give_remaining);
}

// Balance and holder rows carry the token's stored supply, which the indexer can
// write in exponent notation ('1e+21'); every amount on the row is served in fixed
// decimal notation.
function balancePass(db, data){
    for(let row of data)
        for(const field of ['amount', 'supply', 'coin_price'])
            if(Object.prototype.hasOwnProperty.call(row, field))
                row[field] = db.util.plainDecimal(row[field]);
}

function configsPass(data){
    for(const row of data)
        row.param_value = redactConfigValue(row.param_name, row.param_value);
}

// Runs whichever pass this method's page needs, in the order getData ran them.
// A page of no rows takes none of them: every pass reads the whole page in one
// batched query, which there is nothing to build a batch from.
async function applyPostPasses(db, config, data){
    if(!Array.isArray(data) || !data.length)
        return data;
    let method = config.data.method;
    if(method=='getDispensers')
        await dispenserPass(db, config, data);
    if(method=='getDispenses')
        dispensePass(data);
    if(method=='getContracts')
        await contractPass(db, config, data);
    if(method=='getValidators')
        await validatorPass(db, config, data);
    if(method=='getOrders')
        orderPass(db, data);
    if(method=='getBalances' || method=='getHolders')
        balancePass(db, data);
    if(method=='getConfigs')
        configsPass(data);
    return data;
}

module.exports = { dispenserLifecyclePass, dispenserPass, configsPass, applyPostPasses };
