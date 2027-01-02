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
 * XChain Explorer - stand-ins for the link preview tests
 *
 ********************************************************************/

'use strict';

const PNG = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.alloc(40, 1)]);
const GIF = (size) => Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(size - 6, 7)]);

const Utility = require('../../../../src/lib/utility.js');

const util = Object.create(Utility.prototype);

/** A host whose database answers by table and counts every read. */
function standInHost({ token = {}, files = {}, stored = {}, addresses = {} } = {}){
    const reads = [];
    const db = {
        util, pools: { BTC: {}, LTC: {} }, decoderDb: { BTC: 'Dec_BTC', LTC: 'Dec_LTC' },
        async doQuery(config, sql, args){
            reads.push(sql);
            if(/FROM\s+index_tickers t2/.test(sql)) return token[args[1]] ? [token[args[1]]] : [];
            if(/FROM\s+files f1/.test(sql)) return files[args[0]] || [];
            if(/FROM index_addresses/.test(sql)) return addresses[args[0]] ? [{ id: addresses[args[0]] }] : [];
            throw new Error('unexpected read: ' + sql);
        },
        async doDecoderQuery(config, sql, args){
            reads.push(sql);
            return args.slice(1).filter(hash => stored[hash]).map(hash => ({ hash, raw_data: stored[hash].bytes, data: stored[hash].data || 'FILE|0|x|image/png|' }));
        }
    };
    return { db, reads, observeCoinTip: async () => {} };
}

function tokenRow(tick, more = {}){
    return { tick, tick_id: 7, supply: '21', max_supply: '21', decimals: 0, description: null, lock_max_supply: 1,
        doc_index: null, doc_hash: null, doc_gated: 0, doc_ordinal: 0, doc_count: 1, linked_picture: null, ...more };
}

const plainFile = (hash, more = {}) => [{ file_index: 1, file_tx_hash: hash, gated: 0, file_ordinal: 0, file_count: 1, manifest_action_index: null, ...more }];

/** Outside servers that answer from a table: bytes, 'slow' or 'gone'. */
function standInOutside(answers = {}){
    const asked = [];
    return { asked, async get(address){
        asked.push(address);
        const answer = answers[address];
        if(answer === 'slow') return { bytes: null, waiting: true };
        return { bytes: Buffer.isBuffer(answer) ? answer : null, waiting: false };
    } };
}

module.exports = { PNG, GIF, standInHost, tokenRow, plainFile, standInOutside };
