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
 * XChain Explorer - the small parts every link preview card is made of
 *
 * Plain text from strangers, amounts, times, shortened addresses and the
 * card object itself. Nothing here reads the database.
 *
 ********************************************************************/

'use strict';

const { coinOf } = require('../coins.js');

const DECIMAL_RE = /^(-?)(\d+)(?:\.(\d*))?(?:e([+-]?\d{1,4}))?$/i;
const BREAK_RE = /[\p{Cc}\p{Zl}\p{Zp}]+/gu;
const INVISIBLE_RE = /[\p{Cf}\p{Co}\p{Cn}\p{Cs}]+/gu;
const MAX_WHOLE_DIGITS = 24;
const MAX_AMOUNT_LENGTH = 36;
const NETWORK_WORDS = { mainnet: '', testnet: ' testnet', regtest: ' regtest' };

function isBlank(value){
    return value === null || value === undefined || value === '';
}

/** Cut a text to a number of characters, marked with an ellipsis. */
function cut(value, limit){
    const characters = Array.from(value);
    return characters.length <= limit
        ? value : characters.slice(0, limit - 1).join('').trimEnd() + '…';
}

/** One line of plain text without control characters and text direction marks. */
function plain(value, limit = 120){
    if(isBlank(value)) return '';
    const text = String(value).slice(0, 4000).toWellFormed()
        .replace(BREAK_RE, ' ').replace(INVISIBLE_RE, '').replace(/\s+/gu, ' ').trim();
    return cut(text, limit);
}

/** A stranger's text in quotation marks, or an empty text when nothing is left of it. */
function quoted(value, limit = 120){
    const text = plain(value, limit);
    return text ? `“${text}”` : '';
}

/** A token name short enough for a title. */
function tokenName(value){
    return plain(value, 32);
}

/** An address or a hash, shortened in the middle. */
function shortened(value, head = 6, tail = 4){
    const text = plain(value, 130);
    return text.length <= head + tail + 1 ? text : `${text.slice(0, head)}…${text.slice(-tail)}`;
}

function grouped(digits){
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Write a decimal out in full, without an exponent, as its sign, whole part and fraction. */
function decimalParts(value){
    const match = DECIMAL_RE.exec(String(value).trim());
    if(!match) return null;
    let whole = match[2];
    let fraction = match[3] || '';
    const exponent = Number(match[4] || 0);
    if(exponent > 0){
        fraction = fraction.padEnd(exponent, '0');
        whole += fraction.slice(0, exponent);
        fraction = fraction.slice(exponent);
    } else if(exponent < 0){
        whole = whole.padStart(1 - exponent, '0');
        fraction = whole.slice(exponent) + fraction;
        whole = whole.slice(0, exponent);
    }
    return {
        sign: match[1],
        whole: whole.replace(/^0+(?=\d)/, ''),
        fraction: fraction.replace(/0+$/, '')
    };
}

/** An amount in full with grouped digits, never rounded; a very long one ends in an ellipsis. */
function amount(value){
    if(isBlank(value)) return '';
    const parts = decimalParts(value);
    if(!parts) return plain(value, 24);
    const { sign, whole, fraction } = parts;
    if(whole.length > MAX_WHOLE_DIGITS)
        return `${sign}${grouped(whole).slice(0, 15).replace(/,$/, '')}… (${whole.length} digits)`;
    const text = sign + grouped(whole) + (fraction ? '.' + fraction : '');
    return text.length <= MAX_AMOUNT_LENGTH ? text : text.slice(0, MAX_AMOUNT_LENGTH - 1) + '…';
}

/** An amount with its token, either of them alone when the other is missing. */
function tokens(value, tick){
    return [amount(value), tokenName(tick)].filter(Boolean).join(' ');
}

/** A count with its noun. */
function counted(value, one, many = one + 's'){
    return `${amount(value)} ${Number(value) === 1 ? one : many}`;
}

/** A block time the way the explorer writes it in UTC. */
function time(seconds){
    const value = Number(seconds);
    if(isBlank(seconds) || !Number.isFinite(value) || value <= 0 || value > 8.64e12) return '';
    return new Date(value * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

/** Name the chain and the network of a coin code such as BTC or TDOGE, or null. */
async function chainOf(host, code){
    const config = await host.configInfo.getConfig();
    const coin = String(code).toUpperCase();
    for(const [network, prefix] of Object.entries(config.COIN_PREFIXES || {}))
        for(const [base, name] of Object.entries(config.COIN_NETWORKS || {}))
            if(prefix + base === coin)
                return { coin, network, chainName: name, place: name + (NETWORK_WORDS[network] ?? ` ${network}`) };
    return null;
}

/**
 * The token whose picture a card may show: only one that is surely on the page's own chain.
 * An action names a chain by its coin without the network, which is always the page's own.
 */
function tickHere(chain, words){
    if(isBlank(words.tick)) return null;
    if(!('tickCoin' in words)) return words.tick;
    const page = coinOf(chain.coin);
    const named = String(words.tickCoin ?? '').toUpperCase();
    return page && (named === page.base || named === page.code) ? words.tick : null;
}

const TAG_STATUS = { 'Waiting for confirmation': ' (waiting for confirmation)', 'Not valid': ' (not valid)' };

/** Put a card together: two to four facts, and the texts of the page's tags. */
function buildCard({ kind, number, chain, title, description, facts, status = null, tick = null, when = '' }){
    const shownTitle = plain(title, 90);
    const shownDescription = plain(description, 260) || null;
    const tagTitle = shownTitle + (TAG_STATUS[status] || '');
    return {
        kind,
        number: String(number),
        coin: chain.coin,
        network: chain.network,
        chainName: chain.chainName,
        title: shownTitle,
        description: shownDescription,
        facts: facts.filter((fact) => fact && !isBlank(fact.value)).slice(0, 4),
        status,
        picture: null,
        pictureType: null,
        pictureTick: isBlank(tick) ? null : String(tick),
        tags: {
            title: `${tagTitle} on ${chain.place}`,
            description: [shownDescription, when].filter(Boolean).join(' ') || `${tagTitle} on ${chain.place}.`,
            alt: `XChain Explorer card: ${tagTitle} on ${chain.place}`
        }
    };
}

module.exports = { isBlank, plain, quoted, tokenName, shortened, amount, tokens, counted, time, chainOf, tickHere, buildCard };
