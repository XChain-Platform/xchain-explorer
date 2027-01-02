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
 * XChain Explorer - the words of actions on tokens
 *
 * Moving, making, ending and pausing tokens.
 *
 ********************************************************************/

'use strict';

const { isBlank, tokenName, shortened, amount, tokens, counted } = require('../parts.js');
const { who, number } = require('./common.js');

const ISSUE_CHANGES = {
    1: 'changed the description of', 2: 'changed the minting of', 3: 'changed the locks of',
    4: 'changed the callback of', 5: 'changed the lists of', 7: 'changed the bridge settings of'
};

/** The words of a SEND, an AIRDROP or a DESTROY from the sums the database made. */
function movement(info){
    const legs = info.legs || {};
    const valid = Number(legs.valid_legs) || 0;
    const all = Number(legs.leg_count) || 0;
    const used = valid || all;
    const mixed = Number(valid ? legs.valid_tokens : legs.token_count) > 1;
    const tick = (valid ? legs.valid_tick : legs.any_tick) ?? info.tick;
    const total = (valid ? legs.valid_total : legs.total) ?? info.amount;
    return {
        what: mixed ? 'several tokens' : tokens(total, tick) || 'tokens',
        tick: mixed ? null : tick,
        count: used,
        refused: valid ? all - valid : 0
    };
}

function refusedNote(refused){
    return refused ? ` ${counted(refused, 'more part')} of it ${refused === 1 ? 'was' : 'were'} not valid.` : '';
}

function send(info){
    const moved = movement(info);
    const one = info.legs && info.legs.any_destination;
    const target = moved.count > 1 ? counted(moved.count, 'recipient') : isBlank(one) ? '' : shortened(one);
    const to = target ? ` to ${target}` : '';
    return {
        title: `Send of ${moved.what}${moved.count > 1 ? to : ''}`,
        sentence: `${who(info)} sent ${moved.what}${to}.${refusedNote(moved.refused)}`,
        tick: moved.tick,
        target: moved.count > 1 ? { label: 'Recipients', value: amount(moved.count) } : { label: 'To', value: target }
    };
}

function airdrop(info){
    const moved = movement(info);
    const reached = Number(info.legs && info.legs.reached) || 0;
    const list = moved.count > 1 ? counted(moved.count, 'list') : `list ${number(info.list_action_index)}`;
    return {
        title: moved.count > 1 ? `Airdrop to ${list}` : `Airdrop of ${moved.what} each`,
        sentence: (moved.count > 1
            ? `${who(info)} airdropped ${moved.tick ? tokenName(moved.tick) : 'several tokens'} to ${list}.`
            : `${who(info)} airdropped ${moved.what} to each recipient on ${list}.`) + refusedNote(moved.refused),
        tick: moved.tick,
        target: { label: 'Recipients', value: reached ? amount(reached) : '' }
    };
}

function destroy(info){
    const moved = movement(info);
    return {
        title: `Destroy of ${moved.what}`,
        sentence: `${who(info)} destroyed ${moved.what} for good.${refusedNote(moved.refused)}`,
        tick: moved.tick
    };
}

function mint(info){
    const what = tokens(info.amount, info.tick);
    const away = !isBlank(info.destination) && info.destination !== info.source;
    return {
        title: `Mint of ${what}`,
        sentence: `${who(info)} minted ${what}${away ? ` to ${shortened(info.destination)}` : ''}.`,
        tick: info.tick,
        target: away ? { label: 'To', value: shortened(info.destination) } : null
    };
}

function issue(info){
    const name = tokenName(info.tick);
    const format = Number(info.action_format);
    const moved = isBlank(info.transfer) ? '' : ` Its ownership goes to ${shortened(info.transfer)}.`;
    const change = format === 6
        ? 'changed which contract controls' : ISSUE_CHANGES[format] || 'issued';
    return {
        title: change === 'issued' ? `Issue of ${name}` : `Change of ${name}`,
        sentence: `${who(info)} ${change} the token ${name}.${moved}`,
        tick: info.tick,
        target: change === 'issued' && !isBlank(info.max_supply)
            ? { label: 'Max supply', value: amount(info.max_supply) } : null
    };
}

function sweep(info){
    const kinds = { balances: 'balances', ownerships: 'token ownerships', orders: 'orders', swaps: 'swaps', dispensers: 'dispensers' };
    const named = Object.keys(kinds).filter((key) => Number(info[key]) === 1).map((key) => kinds[key]);
    const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0] || 'holdings';
    return {
        title: `Sweep to ${shortened(info.destination)}`,
        sentence: `${who(info)} moved all its ${list} to ${shortened(info.destination)}.`
    };
}

function sleep(info){
    const subject = Number(info.type) === 2 ? tokenName(info.tick) : 'an address';
    const until = Number(info.resume_block);
    const end = until === -1 ? 'indefinitely' : until === 0 ? 'no longer' : `until block ${amount(info.resume_block)}`;
    return {
        title: `Sleep of ${subject}`,
        sentence: until === 0 ? `${who(info)} ended the sleep of ${subject}.`
            : `${who(info)} put ${subject === 'an address' ? 'its address' : subject} to sleep ${end}.`,
        tick: Number(info.type) === 2 ? info.tick : null
    };
}

function callback(info){
    const name = tokenName(info.tick);
    const paid = isBlank(info.callback_tick) ? '' : ` Its holders receive ${tokenName(info.callback_tick)} for it.`;
    return { title: `Callback of ${name}`, sentence: `${who(info)} called back all ${name}.${paid}`, tick: info.tick };
}

function dividend(info){
    const paid = tokens(info.amount, info.dividend_tick);
    return {
        title: `Dividend for holders of ${tokenName(info.tick)}`,
        sentence: `${who(info)} paid ${paid} for every ${tokenName(info.tick)} held.`,
        tick: info.tick
    };
}

module.exports = { send, airdrop, destroy, mint, issue, sweep, sleep, callback, dividend };
