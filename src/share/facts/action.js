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
 * XChain Explorer - what the link preview card of an action says
 *
 ********************************************************************/

'use strict';

const { ACTION_BASELINE } = require('../../db/action_detail/shared_sql.js');
const { isBlank, plain, quoted, shortened, amount, time, chainOf, tickHere, buildCard } = require('./parts.js');
const { readDetail, verdict, firstRow } = require('./action_reads.js');
const { describe } = require('./words.js');

const INDEX_RE = /^(0|[1-9][0-9]{0,15})$/;

/**
 * Read the card of one action with three statements at most.
 *
 * @param {object} host the explorer instance
 * @param {string} coin coin code as the page path names it
 * @param {string|number} id the action index
 * @returns {Promise<object|null>} the card, or null when there is no such action
 */
async function read(host, coin, id){
    const chain = await chainOf(host, coin);
    if(!chain || !INDEX_RE.test(String(id))) return null;
    const config = { coin: chain.coin, data: {} };
    const identity = await firstRow(host.db, config, ACTION_BASELINE, [Number(id)]);
    if(!identity || isBlank(identity.action_index)) return null;
    const info = await readDetail(host.db, config, { ...identity, action: identity.action || 'UNKNOWN' });
    return actionCard(chain, info);
}

/** Tell one action honestly: what it did, or that it did not count. */
function story(chain, info){
    const words = describe(info.action, info);
    const judged = verdict(info);
    let text = words.sentence;
    if(judged.status) text = `This action is in the blockchain, but it was not valid${judged.reason ? ` (${judged.reason})` : ''}.`;
    else if(!judged.known) text = 'The status of this action is not available.';
    else if(judged.open) text = `${text} It is not complete yet.`;
    const memo = judged.status || !judged.known ? '' : quoted(info.memo, 80);
    return { ...words, tick: tickHere(chain, words), text: memo ? `${text} Memo: ${memo}` : text, status: judged.status, known: judged.known };
}

/** The block and the time as one short sentence for the page's tags. */
function placed(info){
    if(isBlank(info.block_index)) return '';
    const at = time(info.timestamp);
    return `Block ${amount(info.block_index)}${at ? `, ${at}` : ''}.`;
}

function actionCard(chain, info){
    const told = story(chain, info);
    return buildCard({
        kind: 'action',
        number: plain(info.action_index, 20),
        chain,
        title: told.title,
        description: told.text,
        facts: [
            told.target,
            { label: 'Block', value: amount(info.block_index) },
            { label: 'Time', value: time(info.timestamp) },
            { label: 'From', value: shortened(info.source) }
        ],
        status: told.status,
        tick: told.tick,
        when: placed(info)
    });
}

module.exports = { read, actionCard, story, placed };
