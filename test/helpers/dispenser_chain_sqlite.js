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
 *
 * XChain Explorer - a small chain of dispensers, tokens and lists in SQLite
 *
 * Builds the tables of test/integration/fixtures/schema.sql in memory, so the
 * dispenser readers run their own statements instead of canned answers.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { toSqlite, runOnSqlite } = require('./indexer_ddl_sqlite.js');

const SCHEMA = path.join(__dirname, '..', 'integration', 'fixtures', 'schema.sql');
const TABLES = ['blocks', 'transactions', 'actions', 'index_actions', 'index_addresses', 'index_transactions',
    'index_statuses', 'index_memos', 'index_tickers', 'index_coins', 'index_fiats', 'tokens', 'lists', 'list_items',
    'dispensers', 'dispenser_edits', 'dispenser_statuses', 'dispenses', 'credits', 'debits', 'escrows', 'fees'];
const TIP = 983000;
const TIP_TIME = 1799000000;
const BLOCK_SECONDS = 600;

function createStatement(schema, table) {
    const match = schema.match(new RegExp('CREATE TABLE ' + table + ' \\([\\s\\S]*?\\) ENGINE[^;]*;'));
    if (!match) throw new Error('CREATE TABLE ' + table + ' not found');
    // A comma left before a comment would end the column list early once the keys are gone.
    return toSqlite(match[0].replace(/--[^\n]*/g, ''));
}

// Opens the tables and returns writers that name everything by its text.
function openDispenserChain() {
    const sqlite = new DatabaseSync(':memory:');
    const schema = fs.readFileSync(SCHEMA, 'utf8');
    for (const table of TABLES) sqlite.exec(createStatement(schema, table));
    const run = (sql, ...args) => sqlite.prepare(sql).run(...args);
    const ids = new Map();
    let action = 0;

    const id = (table, column, text) => {
        if (text === null || text === undefined) return null;
        const key = table + ':' + text;
        if (!ids.has(key)) {
            const next = ids.size + 1;
            run(`INSERT INTO ${table} (id, ${column}) VALUES (?, ?)`, next, text);
            ids.set(key, next);
        }
        return ids.get(key);
    };
    const address = (text) => id('index_addresses', 'address', text);
    const tick = (text) => id('index_tickers', 'tick', text);
    const status = (text) => id('index_statuses', 'status', text);
    const coin = (text) => id('index_coins', 'coin', text);

    for (let block = TIP - 40; block <= TIP; block += 1)
        run('INSERT INTO blocks (block_index, block_time) VALUES (?, ?)', block, TIP_TIME - ((TIP - block) * BLOCK_SECONDS));

    // Adds one action `age` blocks below the tip and returns its index.
    function add(name, { source = 'owner', age = 30 } = {}) {
        action += 1;
        const block = TIP - age;
        run('INSERT INTO index_transactions (id, hash) VALUES (?, ?)', action, 'hash-' + action);
        run('INSERT INTO transactions (tx_index, block_index, tx_hash_id, source_id) VALUES (?, ?, ?, ?)',
            action, block, action, address(source));
        run('INSERT INTO actions (action_index, block_index, tx_index, action_id, source_id, action_format) VALUES (?, ?, ?, ?, ?, 0)',
            action, block, action, id('index_actions', 'action', name), address(source));
        return action;
    }

    const typeOf = (items, type) => type ?? (items.every((item) => typeof item === 'number') ? 3 : 2);

    return {
        sqlite,
        run,
        address,
        query: (sql, args) => runOnSqlite(sqlite, sql.replace(/\bGREATEST\(/g, 'MAX('), args),
        // A list of addresses, of other lists (numbers) or of ticks (type 1).
        list(items, { type, edits = null, verdict = 'valid', age } = {}) {
            const index = add('LIST', { age });
            const kind = typeOf(items, type);
            run('INSERT INTO lists (action_index, type, list_action_index, status_id) VALUES (?, ?, ?, ?)',
                index, kind, edits, status(verdict));
            for (const item of items) {
                const itemId = kind === 1 ? tick(item) : kind === 2 ? address(item) : item;
                run('INSERT INTO list_items (action_index, item_id) VALUES (?, ?)', index, itemId);
            }
            return index;
        },
        token(name, { owner = 'owner', allow = null, block = null, escrow = null } = {}) {
            run('INSERT INTO tokens (tick_id, owner_id, allow_list, block_list, escrow_action_index) VALUES (?, ?, ?, ?, ?)',
                tick(name), address(owner), allow, block, escrow);
        },
        dispenser(fields = {}) {
            const d = { source: 'owner', pay: 'pay', give: 'GOODS', get: null, amount: '1', price: '0.001', escrow: '5',
                ownership: 0, expiration: TIP_TIME + 1000000, allow: null, block: null, verdict: 'valid',
                lifecycle: 'open', coin: 'BTC', ...fields };
            const index = add('DISPENSER', d);
            run(`INSERT INTO dispensers (action_index, give_coin_id, give_tick_id, give_amount, give_escrow, give_ownership,
                    get_coin_id, get_tick_id, get_amount, get_address_id, expiration, allow_list, block_list, status_id)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            index, coin('BTC'), tick(d.give), d.amount, d.escrow, d.ownership, coin(d.coin), tick(d.get), d.price,
            address(d.pay), d.expiration, d.allow, d.block, status(d.verdict));
            run('INSERT INTO dispenser_statuses (action_index, dispenser_action_index, status_id) VALUES (?, ?, ?)',
                index, index, status(d.lifecycle));
            return index;
        },
        edit(dispenser, { expiration = null, allow = null, block = null, verdict = 'valid', age = 10 } = {}) {
            const index = add('DISPENSER_EDIT', { age });
            run(`INSERT INTO dispenser_edits (action_index, dispenser_action_index, expiration, allow_list, block_list, status_id)
                 VALUES (?, ?, ?, ?, ?, ?)`, index, dispenser, expiration, allow, block, status(verdict));
            return index;
        },
        lifecycle(dispenser, text, { age, index = add('DISPENSER_CLOSE', { age }) } = {}) {
            run('INSERT INTO dispenser_statuses (action_index, dispenser_action_index, status_id) VALUES (?, ?, ?)',
                index, dispenser, status(text));
            return index;
        }
    };
}

module.exports = { openDispenserChain, TIP, TIP_TIME };
