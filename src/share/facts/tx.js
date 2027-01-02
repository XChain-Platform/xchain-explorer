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
 * XChain Explorer - what the link preview card of a transaction says
 *
 ********************************************************************/

'use strict';

const { transactionSql } = require('../../db/share_sql/transaction.js');
const { canonicalTransactionHash } = require('../../lib/transaction_hash.js');
const { isBlank, plain, shortened, tokens, counted, amount, time, chainOf, buildCard } = require('./parts.js');
const { readDetail } = require('./action_reads.js');
const { story, placed } = require('./action.js');
const { memberWords, describe } = require('./words.js');

const INDEX_RE = /^(0|[1-9][0-9]{0,15})$/;
const WAITING = 'Waiting for confirmation';

/**
 * Read the card of one transaction with three statements at most.
 *
 * @param {object} host the explorer instance
 * @param {string} coin coin code as the page path names it
 * @param {string|number} id the transaction hash, or its number
 * @returns {Promise<object|null>} the card, or null when there is no such transaction
 */
async function read(host, coin, id){
    const chain = await chainOf(host, coin);
    const text = String(id);
    const hash = canonicalTransactionHash(text);
    if(!chain || (!hash && !INDEX_RE.test(text))) return null;
    const config = { coin: chain.coin, data: {} };
    const rows = await host.db.doQuery(config, transactionSql(!!hash), [hash || Number(text)]);
    if(rows && rows.length) return confirmedCard(host.db, config, chain, rows);
    return hash ? pendingCard(host.db, config, chain, hash) : null;
}

/** The action that speaks for a transaction: a batch or a contract call, else its first. */
function leadingRow(rows){
    const first = (list) => [...list].sort((a, b) => Number(a.action_index) - Number(b.action_index))[0];
    return first(rows.filter((row) => row.action === 'BATCH'))
        || first(rows.filter((row) => row.action === 'EXECUTE')) || first(rows);
}

async function confirmedCard(db, config, chain, rows){
    const actions = rows.filter((row) => Number(row.members) > 0);
    const count = actions.reduce((sum, row) => sum + Number(row.members), 0);
    if(!count) return transactionCard(chain, rows[0], {
        text: `This is a plain ${chain.chainName} transaction without an XChain action.`, status: null, tick: null
    });
    const lead = leadingRow(actions);
    const info = await readDetail(db, config, { ...lead, action: lead.action || 'UNKNOWN' });
    return transactionCard(chain, { ...info, source: rows[0].source, tx_hash: rows[0].tx_hash, tx_index: rows[0].tx_index },
        inside(chain, info, actions, count));
}

/**
 * Tell what is inside: the one action in full, or the count of them by type. The action
 * is named once more only where the text says no more than that it did not count.
 */
function inside(chain, info, actions, count){
    const told = story(chain, info);
    const whole = info.action === 'BATCH' || info.action === 'EXECUTE';
    if(count === 1 || whole) return {
        text: told.text, status: told.status, tick: told.tick, inside: told.status || !told.known ? told.title : null
    };
    const words = memberWords(byType(actions));
    const first = told.status ? ` The first of them, ${told.title}, was not valid.`
        : told.known ? ` The first of them: ${told.title}.` : '';
    return { text: `This transaction holds ${counted(count, 'action')}: ${words}.${first}`, status: null, tick: told.tick };
}

/** Add up the formats of one type, which the statement keeps apart. */
function byType(actions){
    const sums = new Map();
    for(const row of actions)
        sums.set(row.action, (sums.get(row.action) || 0) + Number(row.members));
    return [...sums].map(([action, members]) => ({ action, members }));
}

function transactionCard(chain, row, told){
    return buildCard({
        kind: 'tx',
        number: plain(row.tx_index, 20),
        chain,
        title: `Transaction ${shortened(row.tx_hash, 4, 4)}`,
        description: told.text,
        facts: [
            { label: 'Action', value: plain(told.inside, 60) },
            { label: 'Block', value: amount(row.block_index) },
            { label: 'Time', value: time(row.timestamp) },
            { label: 'From', value: shortened(row.source) }
        ],
        status: told.status,
        tick: told.tick,
        when: placed(row)
    });
}

/** What a waiting transaction asks for, from the decoder's own reading of it. */
function waitingTitle(db, config, decoded){
    const fields = String(decoded.data || '').split('|');
    const literal = (tick) => isBlank(tick) || String(tick).startsWith('^') ? null : tick;
    if(decoded.action === 'MINT' && /^\d+(\.\d+)?$/.test(fields[3] || '') && literal(fields[2]))
        return { title: `Mint of ${tokens(fields[3], fields[2])}`, tick: fields[2] };
    if(decoded.action === 'SEND'){
        const row = db.pendingListRow(decoded, config);
        const people = Number(row.recipient_count) || 0;
        if(people && literal(row.recipient_tick)) return {
            title: `Send of ${tokens(row.recipient_total, row.recipient_tick)}${people > 1 ? ` to ${counted(people, 'recipient')}` : ''}`,
            tick: row.recipient_tick
        };
    }
    if(decoded.action === 'ISSUE' && literal(fields[2]))
        return { title: describe('ISSUE', { tick: fields[2], action_format: fields[1] }).title, tick: fields[2] };
    const noun = plain(decoded.action, 40).toLowerCase().replace(/_/g, ' ');
    return { title: noun ? `${noun.charAt(0).toUpperCase()}${noun.slice(1)} action` : 'XChain action', tick: null };
}

async function pendingCard(db, config, chain, hash){
    const raw = await db.getDecoderMempoolTransaction(config, hash);
    const decoded = raw && !raw.lookup_incomplete ? db.decodeMempoolRowCached(config, raw) : null;
    if(!decoded) return null;
    const asked = waitingTitle(db, config, decoded);
    return buildCard({
        kind: 'tx',
        number: 0,
        chain,
        title: `Transaction ${shortened(hash, 4, 4)}`,
        description: `${asked.title}. It is waiting to be confirmed in a block and has no effect yet.`,
        facts: [
            { label: 'First seen', value: time(decoded.first_seen) },
            { label: 'From', value: shortened(decoded.source) }
        ],
        status: WAITING,
        tick: asked.tick
    });
}

module.exports = { read, transactionSql, leadingRow };
