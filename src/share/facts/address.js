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
 * XChain Explorer - what the link preview card of an address says
 *
 ********************************************************************/

'use strict';

const { GAS_TICK } = require('../../protocol/constants.js');
const { ADDRESS_FACTS_SQL } = require('../../db/share_sql/address.js');
const { canonicalCoinAddress } = require('../../explorer/request/address_shape.js');
const { isBlank, shortened, tokens, counted, chainOf, buildCard } = require('./parts.js');

/**
 * Read the card of one address with one statement.
 *
 * @param {object} host the explorer instance
 * @param {string} coin coin code as the page path names it
 * @param {string} id the address
 * @returns {Promise<object|null>} the card, or null for an address nobody used yet
 */
async function read(host, coin, id){
    const chain = await chainOf(host, coin);
    if(!chain) return null;
    const address = canonicalCoinAddress(await host.configInfo.getConfig(), chain.coin, id);
    if(!address) return null;
    const rows = await host.db.doQuery({ coin: chain.coin, data: {} }, ADDRESS_FACTS_SQL, [GAS_TICK, address, address]);
    const row = rows && rows[0];
    if(!row || isBlank(row.id)) return null;
    return addressCard(chain, address, row);
}

/** Say what an address holds, in plain words. */
function addressCard(chain, address, row){
    const held = Number(row.tokens_held) || 0;
    const issued = Number(row.tokens_issued) || 0;
    const balance = tokens(isBlank(row.gas_amount) ? '0' : row.gas_amount, GAS_TICK);
    const others = isBlank(row.gas_amount) ? held : Math.max(0, held - 1);
    const holding = held === 0 ? 'holds no tokens right now'
        : isBlank(row.gas_amount) ? `holds ${counted(held, 'token')}`
            : others ? `holds ${balance} and ${counted(others, 'other token')}` : `holds ${balance}`;
    const name = shortened(address, 8, 6);
    return buildCard({
        kind: 'address',
        number: row.id,
        chain,
        title: name,
        description: `This address ${holding}.${issued ? ` It is the issuer of ${counted(issued, 'token')}.` : ''}`,
        facts: [
            { label: `${GAS_TICK} balance`, value: balance },
            { label: 'Tokens held', value: counted(held, 'token').split(' ')[0] },
            { label: 'Tokens issued', value: counted(issued, 'token').split(' ')[0] }
        ]
    });
}

module.exports = { read, addressCard, ADDRESS_FACTS_SQL };
