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
 * XChain Explorer - the words of validators, contracts and bridges
 *
 * Staking, contracts, polls, checkpoints, prices and what crosses between chains.
 *
 ********************************************************************/

'use strict';

const { GAS_TICK } = require('../../../protocol/constants.js');
const { isBlank, plain, quoted, tokenName, shortened, amount, tokens, counted } = require('../parts.js');
const { who, number, place } = require('./common.js');

/** Staking goes to a validator, or to a contract when one is named. */
function stake(info){
    const tick = isBlank(info.tick) ? GAS_TICK : info.tick;
    const what = tokens(info.amount, tick);
    const where = isBlank(info.target_contract_index) ? 'as a validator' : `on contract ${number(info.target_contract_index)}`;
    return { title: `Stake of ${what}`, sentence: `${who(info)} staked ${what} ${where}.`, tick };
}

function unstake(info){
    const tick = isBlank(info.tick) ? GAS_TICK : info.tick;
    const what = tokens(info.amount, tick);
    const where = isBlank(info.target_contract_index) ? 'of validator stake' : `from contract ${number(info.target_contract_index)}`;
    const until = isBlank(info.cooldown_end_block) ? '' : ` The waiting time ends at block ${amount(info.cooldown_end_block)}.`;
    return {
        title: `Unstake of ${what}`, tick,
        sentence: isBlank(info.source) ? `A stake of ${what} was paid back.` : `${who(info)} took back ${what} ${where}.${until}`
    };
}

function delegate(info){
    const format = Number(info.action_format);
    const contract = isBlank(info.target_contract_index) ? '' : ` on contract ${number(info.target_contract_index)}`;
    return format === 2 || format === 3
        ? { title: 'Signing key revoked', sentence: `${who(info)} revoked a signing key${contract}.` }
        : { title: 'Signing key delegated', sentence: `${who(info)} delegated to a signing key${contract}.` };
}

function collect(info){
    const what = tokens(info.amount, GAS_TICK);
    return { title: `Claim of ${what}`, sentence: `${who(info)} claimed ${what} of validator rewards.`, tick: GAS_TICK };
}

function slash(info){
    const what = tokens(info.amount, GAS_TICK);
    return { title: `Slash of ${what}`, sentence: `A validator lost ${what} of its stake for breaking the rules.`, tick: GAS_TICK };
}

const contractName = (info) => quoted(info.contract_meta_name, 40);
const contractLabel = (info, index) => `contract ${number(index)}${contractName(info) ? ` ${contractName(info)}` : ''}`;

function deploy(info){
    if(Number(info.action_format) === 4){
        const part = isBlank(info.chunk_index) ? '?' : Number(info.chunk_index) + 1;
        return {
            title: `Contract code, part ${part} of ${number(info.total_chunks)}`,
            sentence: `${who(info)} stored a part of the code of a contract.`
        };
    }
    const name = contractName(info);
    return {
        title: `New contract ${name || number(info.action_index)}`,
        sentence: `${who(info)} deployed ${contractLabel(info, info.action_index)}.`
    };
}

function execute(info){
    const method = plain(info.method_name, 40);
    return {
        title: `Contract call${method ? `: ${method}` : ''}`,
        sentence: `${shortened(info.caller || info.source) || 'Someone'} called ${method || 'a method'} on ${contractLabel(info, info.contract_index)}.`
    };
}

function custody(noun, verb){
    return (info) => {
        const what = tokens(info.amount, info.tick);
        return {
            title: `${noun} of ${what}`,
            sentence: `${who(info)} ${verb} ${contractLabel(info, info.contract_index)}: ${what}.`,
            tick: info.tick
        };
    };
}

function vote(info){
    const question = quoted(info.question, 160);
    if(question) return {
        title: 'New poll', sentence: `${who(info)} opened a poll${isBlank(info.tick) ? '' : ` for holders of ${tokenName(info.tick)}`}: ${question}`, tick: info.tick
    };
    if(Number(info.action_format) === 2) return { title: 'Poll closed', sentence: 'A poll closed and its votes were counted.' };
    if(!isBlank(info.delegate_to)) return {
        title: 'Vote delegated',
        sentence: `${who(info)} lets ${shortened(info.delegate_to)} vote${isBlank(info.delegation_tick) ? '' : ` with its ${tokenName(info.delegation_tick)}`}.`,
        tick: info.delegation_tick
    };
    return { title: 'Vote', sentence: `${who(info)} voted in a poll.` };
}

function anchor(info){
    const seq = isBlank(info.checkpoint_seq) ? '' : ` ${amount(info.checkpoint_seq)}`;
    return {
        title: `Checkpoint${seq}`,
        sentence: `Validators anchored checkpoint${seq || ' data'} of ${place(info.chain)}${isBlank(info.anchored_block_index) ? '' : ` at block ${amount(info.anchored_block_index)}`}.`
    };
}

function price(info){
    const first = info.batch_first_round;
    const last = info.batch_last_round;
    if(!isBlank(first) && !isBlank(last)) return {
        title: `Price rounds ${amount(first)} to ${amount(last)}`,
        sentence: `Validators recorded ${counted(info.round_count || Number(last) - Number(first) + 1, 'price round')}.`
    };
    if(!isBlank(info.tick) || !isBlank(info.fiat)) return {
        title: 'Oracle price', sentence: `${who(info)} recorded an oracle price${isBlank(info.tick) ? '' : ` for ${tokenName(info.tick)}`}.`,
        tick: info.tick, tickCoin: info.coin
    };
    const round = isBlank(info.round_number) ? '' : ` ${amount(info.round_number)}`;
    return { title: `Price round${round}`, sentence: `Validators recorded price round${round}.` };
}

function bridge(info){
    const what = tokenName(info.tick) || 'a token';
    const to = place(info.dest_chain);
    const arrived = [2, 5].includes(Number(info.action_format));
    // A settlement keeps the name a token has at home; only the gas token has one name everywhere.
    const unclear = arrived && info.tick !== GAS_TICK;
    return {
        title: `Bridge of ${what} to ${to}`,
        sentence: `${what.charAt(0).toUpperCase()}${what.slice(1)} ${arrived ? 'arrived on' : 'is on its way to'} ${to}${isBlank(info.dest_address) ? '' : ` for ${shortened(info.dest_address)}`}.`,
        tick: info.tick,
        ...(unclear ? { tickCoin: null } : null)
    };
}

module.exports = { stake, unstake, delegate, collect, slash, deploy, execute, custody, vote, anchor, price, bridge };
