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
 * XChain Explorer - the fee fields of a pre-flight
 *
 * How the caller's transaction settles the protocol fee: the mode it names and
 * the outputs it pays with. Each reader answers undefined when the caller gave
 * nothing and null when the value is refused, so the route decides the reply.
 *
 ********************************************************************/

'use strict';

// The settlement mode in lower case, one of the two the indexer knows.
function readFeeMode(value, util){
    if(util.isNull(value)) return undefined;
    let feeMode = String(value).toLowerCase();
    return (feeMode !== 'xchain' && feeMode !== 'native') ? null : feeMode;
}

// Bounds on the outputs a pre-flight caller may name; the indexer applies the same ones.
const MAX_FEE_OUTPUTS = 100;
const MAX_FEE_OUTPUTS_TEXT = 32768;
const MAX_FEE_OUTPUT_ADDRESS = 128;
const MAX_FEE_OUTPUT_VALUE = 32;

// The transaction outputs of a pre-flight: a list in a POST body, the same list as JSON text in
// a query. Answers undefined when none were given and null when they cannot be read.
function readFeeOutputs(value){
    if(value === undefined || value === null || value === '') return undefined;
    if(typeof value === 'string'){
        if(value.length > MAX_FEE_OUTPUTS_TEXT) return null;
        try { value = JSON.parse(value); } catch(e){ return null; }
    }
    if(!Array.isArray(value) || value.length > MAX_FEE_OUTPUTS) return null;
    let outputs = [];
    for(let output of value){
        if(output === null || typeof output !== 'object' || Array.isArray(output)) return null;
        let address = output.address === undefined ? null : output.address;
        let amount  = ['string', 'number'].includes(typeof output.value) ? String(output.value) : '';
        if(address !== null && (typeof address !== 'string' || address.length > MAX_FEE_OUTPUT_ADDRESS)) return null;
        if(amount.length > MAX_FEE_OUTPUT_VALUE || !/^\d+(\.\d+)?$/.test(amount)) return null;
        outputs.push({ address, value: amount });
    }
    return outputs;
}

module.exports = { MAX_FEE_OUTPUTS, readFeeMode, readFeeOutputs };
