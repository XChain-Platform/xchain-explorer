/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

'use strict';

const sinon = require('sinon');
const Database = require('../../../../../../src/db/index.js');
const Utility = require('../../../../../../src/lib/utility.js');

const HASH = 'a'.repeat(64);
const OTHER_HASH = 'b'.repeat(64);
const SOURCE = 'sourceAddress';
const DEST = 'destinationAddress';

function config(search = HASH, type = 'tx_hash'){
    return { coin: 'RBTC', type: 'api', data: {
        search, type, query: {}, sql: { where: { data: '' } }
    } };
}

function row(hash = HASH, destination = DEST){
    return {
        tx_hash: hash, block_index: 101, block_time: 1800000000,
        source: SOURCE, action: 'SEND', data: `SEND|0|TOK|5|${destination}|memo`
    };
}

function makeDb(){
    const db = Object.create(Database.prototype);
    db.util = new Utility();
    db.decoderDb = { RBTC: 'XChain_BTC_Decoder' };
    db.configInfo = {
        env: {},
        getConfig: sinon.stub().resolves({
            COIN_NETWORKS: { BTC: { mainnet: {} } },
            COIN_PREFIXES: { mainnet: '', testnet: 'T', regtest: 'R' }
        })
    };
    db.doQuery = sinon.stub().resolves([]);
    db.getDecoderConfirmedPending = sinon.stub().resolves({ rows: [], last_block: 100, decoder_tip: 100 });
    db.getDecoderBlockTime = sinon.stub().resolves(null);
    db.getDecoderMempoolFeed = sinon.stub().resolves({ rows: [], read_ok_at: Date.now() });
    db.getDecoderMempoolTransaction = sinon.stub().resolves(null);
    db.getDecoderAddressesByIds = sinon.stub().resolves(new Map([['42', DEST]]));
    db.getExactAddressId = sinon.stub().resolves(42);
    return db;
}

module.exports = { HASH, OTHER_HASH, SOURCE, DEST, config, row, makeDb };
