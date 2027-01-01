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
 * Query parameters of the dispensers that take payments at one address
 *
 * /{COIN}/api/dispensers?address= and /{COIN}/api/dispensers/accepted?address=
 * read the dispensers paid at an address. Every value is checked here, and an
 * odd one answers 400. A request naming none of the parameters is left alone.
 *
 ********************************************************************/

'use strict';

const { canonicalCoinAddress } = require('./address_shape.js');
const { isInvalidProofTick } = require('./tick_shape.js');

const PAID_AT = 'paid_at';
const ORDERS  = ['oldest', 'newest', 'price', 'left'];
const LIST_ONLY = ['open', 'accepts', 'sells', 'order', 'page', 'limit', 'sortorder', 'before', 'after'];

const refuse = (error, code) => ({ error, code });
const present = (query, names) => names.filter((name) => query[name] !== undefined);

function badName(value){
    return typeof value !== 'string' || value.trim() === '' || isInvalidProofTick(value) || value.startsWith('^');
}

// The order names its own direction and page walk, so no other may join it.
function orderRefusal(query){
    if(query.order === undefined)
        return null;
    if(!ORDERS.includes(query.order))
        return refuse('Invalid order; use oldest, newest, price or left', 'INVALID_ORDER');
    if(present(query, ['sortorder', 'before', 'after']).length)
        return refuse('Use order without sortorder, before or after', 'INVALID_ORDER');
    if(query.order === 'price' && query.accepts === undefined)
        return refuse('order=price needs accepts', 'INVALID_ORDER');
    if(query.order === 'left' && query.open !== '1')
        return refuse('order=left needs open=1', 'INVALID_ORDER');
    return null;
}

function filterRefusal(query){
    if(query.open !== undefined && !['0', '1'].includes(query.open))
        return refuse('Invalid open', 'INVALID_OPEN');
    if(query.accepts !== undefined && badName(query.accepts))
        return refuse('Invalid accepts; use coin or the name of a token', 'INVALID_ACCEPTS');
    if(query.sells !== undefined && badName(query.sells))
        return refuse('Invalid sells; use the first letters of a token name', 'INVALID_SELLS');
    return orderRefusal(query);
}

/**
 * Turn a request for the dispensers paid at an address into that lane.
 *
 * @param {object} st the request state; its config gains the lane and the address
 * @returns {{error: string, code: string}|null} the refusal, or null
 */
function paidAtRefusal(st){
    const cfg = st.cfg;
    const query = cfg.data.query || {};
    const accepted = cfg.data.method === 'getDispensersAccepted';
    if(cfg.type !== 'api' || (!accepted && cfg.data.method !== 'getDispensers'))
        return null;
    if(!accepted && !present(query, ['address', 'accepts', 'sells', 'order']).length)
        return null;
    if(!accepted && st.urlPath.length !== 3)
        return refuse('address, accepts, sells and order belong to /api/dispensers?address=', 'INVALID_PARAMETER');
    const canonical = typeof query.address === 'string' && query.address !== ''
        ? canonicalCoinAddress(st.config, cfg.coin, query.address) : false;
    if(canonical === false)
        return refuse('Invalid address', 'INVALID_ADDRESS');
    if(accepted && present(query, LIST_ONLY).length)
        return refuse('This answer takes only address', 'INVALID_PARAMETER');
    const refusal = accepted ? null : filterRefusal(query);
    if(refusal)
        return refusal;
    cfg.data.type   = PAID_AT;
    cfg.data.search = canonical === null ? query.address : canonical;
    return null;
}

module.exports = { PAID_AT, paidAtRefusal };
