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
 *
 * XChain Explorer - every action in plain words
 *
 * The words follow the action page (web/src/actions/details). An offer names
 * both sides but never what one costs in the other, and a price round never
 * names a price: no card says a price.
 *
 * Each entry takes the fields of the action page's own answer and returns
 * { title, sentence, tick, tickCoin }: the title always, the sentence for an
 * action that took effect, the tick of the token the action is about. tickCoin
 * is the chain the action names for that token; without the key the token is on
 * the action's own chain, and a blank one says that its chain is not known.
 *
 ********************************************************************/

'use strict';

const { isBlank, amount, tokens, counted } = require('./parts.js');
const { who, number, place, article, typeWords, memberWords } = require('./words/common.js');
const { send, airdrop, destroy, mint, issue, sweep, sleep, callback, dividend } = require('./words/tokens.js');
const { dispenser, dispense, dispenserStep, offer, offerStep, matched, expired, cancelled, edited } = require('./words/offers.js');
const { broadcast, message, file, link, list, bet, address } = require('./words/records.js');
const { stake, unstake, delegate, collect, slash, deploy, execute, custody, vote, anchor, price, bridge } = require('./words/network.js');

function batch(info){
    const members = (info.members || []).filter((row) => Number(row.members) > 0);
    const total = members.reduce((sum, row) => sum + Number(row.members), 0);
    return {
        title: total ? `Batch of ${counted(total, 'action')}` : 'Batch',
        sentence: `${who(info)} sent ${total ? `${counted(total, 'action')} in one batch: ${memberWords(members)}` : 'a batch of actions'}.`
    };
}

const fixed = (title, sentence) => () => ({ title, sentence });

const WORDS = Object.freeze({
    ADDRESS: address, AIRDROP: airdrop, ANCHOR: anchor,
    ATTEST: fixed('Attestation', 'Validators recorded an answer from outside the chain.'),
    BATCH: batch, BET: bet, BET_EDIT: bet,
    BET_EXPIRE: (info) => ({
        title: 'Bet feed expired', sentence: `Bet feed ${number(info.feed_action_index)} ran out of time and ended.`, tick: info.tick
    }),
    BROADCAST: broadcast, CALLBACK: callback,
    COINPAY: (info) => ({
        title: 'Coin payment for an order match', sentence: `${who(info)} paid for order match ${number(info.obligation_action_index)}.`
    }),
    COINPAY_EXPIRE: (info) => ({
        title: 'Coin payment expired', sentence: `The payment for order match ${number(info.obligation_action_index)} did not arrive in time.`
    }),
    COLLECT: collect,
    CROSS_SETTLE: fixed('Cross-chain settlement', 'A trade between two chains was settled.'),
    DELEGATE: delegate, DEPLOY: deploy,
    DEPOSIT: custody('Deposit', 'put tokens into'), DESTROY: destroy, DISPENSE: dispense, DISPENSER: dispenser,
    DISPENSER_CANCEL: dispenserStep('cancelled', (info, what) => `${who(info)} cancelled ${what}.`), DISPENSER_CLOSE: dispenserStep('closed', (info, what) => `D${what.slice(1)} closed.`),
    DISPENSER_EDIT: dispenserStep('changed', (info, what) => `${who(info)} changed ${what}.`),
    DISPENSER_EXPIRE: dispenserStep('expired', (info, what) => `D${what.slice(1)} ran out of time and ended.`),
    DIVIDEND: dividend, EXECUTE: execute, FILE: file, ISSUE: issue, LINK: link, LIST: list,
    LIST_SHARE: fixed('Shared list version', 'A new version of a shared list arrived from another chain.'),
    MESSAGE: message, MINT: mint,
    NODEPROOF: fixed('Node proof', 'A validator proved that it runs a full node.'),
    ORDER: offer('Order'), ORDER_CANCEL: offerStep('Order', 'cancelled', cancelled), ORDER_EDIT: offerStep('Order', 'changed', edited),
    ORDER_EXPIRE: offerStep('Order', 'expired', expired), ORDER_MATCH: offerStep('Order', 'match', matched),
    PRICE: price,
    ROLLCALL: (info) => ({
        title: `Roll call${isBlank(info.epoch_height) ? '' : ` for epoch ${amount(info.epoch_height)}`}`,
        sentence: 'Validators reported that they are present.'
    }),
    SEND: send, SLASH: slash, SLEEP: sleep, STAKE: stake,
    SWAP: offer('Swap'), SWAP_CANCEL: offerStep('Swap', 'cancelled', cancelled), SWAP_EDIT: offerStep('Swap', 'changed', edited),
    SWAP_EXPIRE: offerStep('Swap', 'expired', expired), SWAP_MATCH: offerStep('Swap', 'match', matched),
    SWEEP: sweep, UNSTAKE: unstake, VOTE: vote, WITHDRAW: custody('Withdrawal', 'took tokens out of'),
    XBRIDGE: bridge,
    XCALL: (info) => ({
        title: `Contract call to ${place(info.target_chain)}`, sentence: `A contract called another contract on ${place(info.target_chain)}.`
    }),
    XEXEC: fixed('Contract call from another chain', 'A contract on another chain called a contract here.'),
    XPOLICY: fixed('Token rules from another chain', 'The rules of a bridged token arrived from its home chain.')
});

/**
 * Put one action into plain words.
 *
 * @param {string} action the action type
 * @param {object} info   the fields of the action page's answer
 * @returns {{title: string, sentence: string, tick: string|null, tickCoin: string|null|undefined, target: object|null}}
 */
function describe(action, info){
    const words = Object.prototype.hasOwnProperty.call(WORDS, action) ? WORDS[action](info) : null;
    const name = typeWords(action);
    const general = name && name !== 'unknown'
        ? { title: `${name.charAt(0).toUpperCase()}${name.slice(1)} action`, sentence: `${who(info)} recorded ${article(name)} ${name} action.` }
        : { title: 'Unknown action', sentence: `${who(info)} recorded an action this explorer does not know.` };
    return { tick: null, target: null, ...general, ...words };
}

module.exports = { describe, memberWords, typeWords, WORDS };
