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
 **********************************************************************
 * Runs getOwnLegs against tables built from the indexer's real DDL, translated
 * to SQLite for type and engine syntax only.
 */

'use strict';

const fs     = require('fs');
const path   = require('path');
const { expect } = require('chai');
const reader = require('../../../../src/db/readers/wallet_reads/own_leg_read.js');
const { siblingCheckout, skipOrFail } = require('../../../helpers/sibling_checkout.js');

const SQL_DIR = path.join(__dirname, '..', '..', '..', '..', '..', 'xchain-indexer', 'src', 'sql');
const TABLES = ['sends', 'credits', 'index_addresses', 'index_tickers', 'index_statuses', 'fees'];

const toSqlite = (ddl) => ddl
    .replace(/BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/(BIGINT|SMALLINT|TINYINT) UNSIGNED/g, '$1')
    .replace(/CHARACTER SET \w+ COLLATE \w+/g, '')
    .replace(/\) ENGINE=\w+[^;]*;/g, ');')
    .replace(/CREATE\s+(?:UNIQUE\s+)?INDEX[^;]*;/gi, '');

describe('own-leg read against the indexer DDL', function () {
    let sqlite;
    let statements = 0;
    const db = {
        doQuery: async (config, query, args) => {
            if(/information_schema/.test(query)) return [{ COLUMN_NAME: 'leg_ordinal' }];
            statements++;
            return sqlite.prepare(query).all(...args);
        }
    };
    const run = (statement, ...args) => sqlite.prepare(statement).run(...args);

    before(function () {
        const verdict = siblingCheckout(__dirname, path.join(SQL_DIR, 'sends.sql'));
        if(!verdict.usable) return skipOrFail(this, verdict, 'the own-leg read guard');
        let DatabaseSync;
        try { ({ DatabaseSync } = require('node:sqlite')); } catch(e) { return this.skip(); }
        sqlite = new DatabaseSync(':memory:');
        for(const table of TABLES) sqlite.exec(toSqlite(fs.readFileSync(path.join(SQL_DIR, table + '.sql'), 'utf8')));
        run("INSERT INTO index_addresses (id, address) VALUES (1,'mine'), (2,'first')");
        run("INSERT INTO index_tickers (id, tick, block_index) VALUES (1,'XCHAIN',1), (2,'PEPE',1)");
        run("INSERT INTO index_statuses (id, status) VALUES (1,'valid'), (2,'invalid: amount')");
        const leg = (action, tick, to, amount, status, ordinal) =>
            run('INSERT INTO sends (action_index, tick_id, destination_id, amount, status_id, leg_ordinal) VALUES (?,?,?,?,?,?)', action, tick, to, amount, status, ordinal);
        leg(10, 1, 2, '2086', 1, 0);
        leg(10, 2, 1, '7', 1, 2);
        leg(10, 1, 1, '1963', 1, 1);
        leg(10, 1, 1, '99', 2, 3);
        leg(9, 1, 1, '1', 1, 0);
        run("INSERT INTO credits (action_index, address_id, tick_id, amount) VALUES (11,1,1,'25'), (11,2,1,'30'), (10,1,1,'5000')");
        run("INSERT INTO fees (action_index, tick_id, amount, method, destination_id) VALUES (11,1,'2',2,1)");
    });

    it('returns valid own legs in wire order and airdrop credits, in one statement', async function () {
        statements = 0;
        const rows = await reader.getOwnLegs.call(db, { coin: 'BTC' }, [10], [11], ['mine']);
        const two = await reader.getOwnLegs.call(db, { coin: 'BTC' }, [], [11], ['mine', 'first']);
        expect(two.map((r) => r.address)).to.deep.equal(['first', 'mine']);
        expect(rows.map((r) => [Number(r.action_index), r.address, r.tick, r.amount, r.fee]))
            .to.deep.equal([[10, 'mine', 'XCHAIN', '1963', null], [10, 'mine', 'PEPE', '7', null], [11, 'mine', 'XCHAIN', '25', '2']]);
        expect(statements).to.equal(2);
    });

    it('asks nothing for a page with no many-leg action', async function () {
        statements = 0;
        expect(await reader.getOwnLegs.call(db, { coin: 'BTC' }, [], [], ['mine'])).to.deep.equal([]);
        expect(statements).to.equal(0);
    });
});
