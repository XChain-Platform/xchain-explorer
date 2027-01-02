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
 * XChain Explorer - the words of messages, files, lists and bets
 *
 * What an address publishes, and what it sets for itself.
 *
 ********************************************************************/

'use strict';

const { isBlank, plain, quoted, shortened, tokens } = require('../parts.js');
const { who, number, place, article } = require('./common.js');

const LIST_TYPES = { 1: 'token', 2: 'address', 3: 'union' };
const BET_TITLES = { 0: 'New bet feed', 1: 'Bet feed cancelled', 3: 'Bet feed resolved', 4: 'Bet feed lists changed' };

function broadcast(info){
    const format = Number(info.action_format);
    const text = quoted(info.message, 180);
    if(format === 3) return {
        title: `Results for feed ${number(info.broadcast_action_index)}`,
        sentence: `${who(info)} broadcast the results of feed ${number(info.broadcast_action_index)}.`
    };
    const noun = format === 1 ? 'an oracle value' : format === 2 ? 'a feed' : 'a message';
    return {
        title: format === 1 ? 'Oracle broadcast' : format === 2 ? 'Feed broadcast' : 'Broadcast',
        sentence: `${who(info)} broadcast ${noun}${text ? `: ${text}` : '.'}`
    };
}

function message(info){
    const to = isBlank(info.destination) ? '' : ` to ${shortened(info.destination)}`;
    const format = isBlank(info.action_format) ? null : Number(info.action_format);
    if(format === 0 || format === 1) return {
        title: 'Encryption key exchange',
        sentence: `${who(info)} exchanged an encryption key with ${shortened(info.destination) || 'another address'}.`
    };
    const text = quoted(info.plaintext_message, 180);
    return text
        ? { title: `Message${to}`, sentence: `${who(info)} wrote${to}: ${text}` }
        : { title: `Encrypted message${to}`, sentence: `${who(info)} sent an encrypted message${to}.` };
}

function file(info){
    const name = quoted(info.name, 48);
    const title = quoted(info.title, 80);
    const type = plain(info.type, 40);
    return {
        title: name ? `File ${name}` : Number(info.action_format) === 2 ? 'Part of a file' : 'File',
        sentence: `${who(info)} stored ${Number(info.action_format) === 2 ? 'a part of a file' : 'a file'}${title ? ` with the title ${title}` : ''}.`,
        target: type ? { label: 'Type', value: type } : null
    };
}

function link(info){
    const from = `${place(info.coin1)} action ${number(info.coin1_action_index)}`;
    const to = `${place(info.coin2)} action ${number(info.coin2_action_index)}`;
    return { title: 'Link between two actions', sentence: `${who(info)} linked ${from} to ${to}.` };
}

function list(info){
    const format = Number(info.action_format);
    const type = LIST_TYPES[info.type];
    const noun = type ? `${type} list` : 'list';
    const edit = Number(info.edit);
    const [word, verb] = format === 2 ? ['shared', 'shared']
        : format === 3 ? ['transferred', 'transferred']
            : format === 5 ? ['details changed', 'changed the details of']
                : edit === 1 ? ['extended', 'added to'] : edit ? ['shortened', 'removed entries from'] : ['', 'created'];
    const title = `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`;
    return {
        title: word ? `${title} ${word}` : `New ${noun}`,
        sentence: `${who(info)} ${verb} ${word && !isBlank(info.list_action_index) ? `${noun} ${number(info.list_action_index)}` : `${article(noun)} ${noun}`}.`
    };
}

function bet(info){
    const format = Number(info.action_format);
    if(format === 2) return {
        title: isBlank(info.amount) ? 'Bet' : `Bet of ${tokens(info.amount, info.tick)}`,
        sentence: `${who(info)} placed a bet on feed ${number(info.feed_action_index)}.`,
        tick: info.tick
    };
    const title = BET_TITLES[format] || 'Bet';
    const label = quoted(info.label, 120);
    return { title, sentence: format === 0
        ? `${who(info)} opened a bet feed${label ? `: ${label}` : '.'}`
        : `${title} by ${who(info)}.`, tick: info.tick };
}

function address(info){
    if(Number(info.action_format) === 1) return {
        title: 'Contract control of an address',
        sentence: `${who(info)} changed which contract controls its actions.`
    };
    return { title: 'Address preferences', sentence: `${who(info)} set the preferences of its address.` };
}

module.exports = { broadcast, message, file, link, list, bet, address };
