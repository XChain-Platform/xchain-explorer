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
 * XChain Explorer - the words every action shares
 *
 * Names of actions, chains and senders, and a count of actions by type.
 *
 ********************************************************************/

'use strict';

const { isBlank, plain, shortened, amount, counted } = require('../parts.js');

// Type names a reader would not understand as a noun.
const TYPE_NOUNS = {
    EXECUTE: 'contract call', DEPLOY: 'contract', COINPAY: 'coin payment', ADDRESS: 'address setting',
    COLLECT: 'reward claim', XBRIDGE: 'bridge transfer', XCALL: 'cross-chain call', XEXEC: 'cross-chain call'
};
const COIN_NAMES = { BTC: 'Bitcoin', LTC: 'Litecoin', DOGE: 'Dogecoin' };

const who = (info) => isBlank(info.source) ? 'Someone' : shortened(info.source);
const number = (value) => plain(value, 24) || '?';
const place = (coin) => COIN_NAMES[coin] || plain(coin, 20) || 'another chain';
const article = (word) => /^[aeiou]/i.test(word) ? 'an' : 'a';

/** Turn a type name into words: ORDER_MATCH becomes "order match". */
function typeWords(action){
    return plain(action, 40).toLowerCase().replace(/_/g, ' ');
}

/** Count the actions of a batch or a transaction by type: "10 mints and 2 sends". */
function memberWords(rows){
    const sorted = [...rows].sort((a, b) => Number(b.members) - Number(a.members));
    const named = sorted.slice(0, 3).map((row) => {
        const word = TYPE_NOUNS[row.action] || typeWords(row.action || 'unknown action');
        const many = /(s|sh|ch|x)$/.test(word) ? `${word}es` : /[^aeiou]y$/.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`;
        return counted(row.members, word, many);
    });
    const rest = sorted.slice(3).reduce((sum, row) => sum + Number(row.members), 0);
    if(rest) named.push(`${amount(rest)} more`);
    return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}` : named[0] || '';
}

module.exports = { who, number, place, article, typeWords, memberWords };
