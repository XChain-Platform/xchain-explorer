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
 *
 **********************************************************************
 *
 * XChain Explorer - the nine coin codes a card can name
 *
 ********************************************************************/

'use strict';

const CHAINS = { BTC: 'Bitcoin', LTC: 'Litecoin', DOGE: 'Dogecoin' };
const NETWORKS = { '': 'mainnet', T: 'testnet', R: 'regtest' };

const COINS = new Map();
for(const [prefix, network] of Object.entries(NETWORKS))
    for(const [base, chainName] of Object.entries(CHAINS))
        COINS.set(prefix + base, Object.freeze({
            code: prefix + base, base, network, chainName,
            // A test network is always named, so that no test token passes for a real one.
            label: network === 'mainnet' ? chainName : `${chainName} ${network}`
        }));

const COIN_CODES = Object.freeze([...COINS.keys()]);

/** The coin of a code written in capitals, or null. */
function coinOf(code){
    return COINS.get(code) || null;
}

module.exports = { coinOf, COIN_CODES };
