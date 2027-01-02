/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 * XChain Explorer - the words of dispensers, orders and swaps
 *
 * An offer names both sides but never what one costs in the other.
 *
 ********************************************************************/

'use strict';

const { isBlank, tokenName, shortened, tokens } = require('../parts.js');
const { who, number, place } = require('./common.js');

/** The token an offer is about, the first side that is one, with the chain named for it. */
function offered(info, sides = ['give', 'get']){
    const name = sides.find((one) => !isBlank(info[`${one}_tick`]));
    return name ? { tick: info[`${name}_tick`], tickCoin: info[`${name}_coin`] } : { tick: null };
}

/** One side of an offer: the token, its ownership, or the chain's own coin. */
function side(info, name, withAmount){
    const tick = info[`${name}_tick`];
    if(Number(info[`${name}_ownership`]) === 1) return `the ownership of ${tokenName(tick)}`;
    const unit = isBlank(tick) ? info[`${name}_coin`] : tick;
    return withAmount ? tokens(info[`${name}_amount`], unit) : tokenName(unit);
}

function dispenser(info){
    const gives = side(info, 'give', true);
    return {
        title: `Dispenser for ${side(info, 'give', false)}`,
        sentence: `${who(info)} opened a dispenser. It gives ${gives} for each payment in ${side(info, 'get', false)}.`,
        ...offered(info, ['give'])
    };
}

function dispense(info){
    const gives = side(info, 'give', true);
    return {
        title: `Dispense of ${gives}`,
        sentence: `Dispenser ${number(info.dispenser_action_index)} gave ${gives} to ${shortened(info.destination)}.`,
        ...offered(info, ['give']),
        target: { label: 'To', value: shortened(info.destination) }
    };
}

/** The later life of a dispenser: closed, cancelled, expired or changed. */
function dispenserStep(word, sentence){
    return (info) => ({
        title: `Dispenser ${word}: ${side(info, 'give', false)}`,
        sentence: sentence(info, `dispenser ${number(info.dispenser_action_index)} for ${side(info, 'give', false)}`),
        ...offered(info, ['give'])
    });
}

/** A new order or swap: what is offered in full, what is asked for by name. */
function offer(noun){
    return (info) => {
        const abroad = !isBlank(info.get_coin) && !isBlank(info.give_coin) && info.get_coin !== info.give_coin && !isBlank(info.get_tick);
        return {
            title: `${noun}: ${side(info, 'give', false)} for ${side(info, 'get', false)}`,
            sentence: `${who(info)} offers ${side(info, 'give', true)} and asks for ${side(info, 'get', false)}${abroad ? ` on ${place(info.get_coin)}` : ''}.`,
            ...offered(info)
        };
    };
}

/** The later life of an order or swap. */
function offerStep(noun, word, sentence){
    return (info) => {
        const pair = `${side(info, 'give', false)} for ${side(info, 'get', false)}`;
        return {
            title: `${noun} ${word}: ${pair}`,
            sentence: sentence(info, `${noun.toLowerCase()} of ${pair}`),
            ...offered(info)
        };
    };
}

const matched = (info, what) => `Two offers met in this ${what.split(' ')[0]} match: ${side(info, 'give', false)} against ${side(info, 'get', false)}.`;
const expired = (info, what) => `The ${what} ran out of time and ended.`;

const cancelled = (info, what) => `${who(info)} cancelled the ${what}.`;
const edited = (info, what) => `${who(info)} changed the ${what}.`;

module.exports = { dispenser, dispense, dispenserStep, offer, offerStep, matched, expired, cancelled, edited };
