/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 * Fixture support for action preload parity.
 *
 * getActionDataBatch used to overlap up to BATCH_CONCURRENCY unmodified
 * getActionData calls, so a page's DB work stayed O(actions x queries): every
 * index ran its own action-type, three ledger-effect, fee and transaction
 * queries. It now prefetches those legs ONCE for the page (buildActionPreload)
 * and threads them in, leaving only the per-handler detail queries per index.
 *
 * This file is the evidence that the rewrite is payload-neutral, and it is
 * deliberately mock-free: the sibling unit suite
 * (db.action-summary-batch-parity.test.js) stubs getActionData itself, so a
 * green there says nothing about getActionData's INTERNALS, which is exactly
 * what changed. Here the real methods run against the real seeded MariaDB and
 * the two paths are compared byte for byte:
 *
 *   baseline  - getActionData(config, idx) per index, cold cache, no preload
 *   batched   - getActionDataBatch(config, [all indexes]), cold cache
 *
 * It also pins the point of the change: a counting wrapper over doQuery proves
 * the page's shared-leg query count stopped scaling with the row count.
 *
 * Requires the integration MariaDB on 127.0.0.1:3307
 * (npm run test:integration:up).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { ACTION_TYPES } = require('../../../../src/action-detail');
const { siblingCheckout } = require('../../../helpers/sibling_checkout');

let fixtureDb;
let integrationDirectory;

function configureFixture(db, directory){
    fixtureDb = db;
    integrationDirectory = directory;
}

const handlerIndexes = new Map();
const batchChildren = new Map();
const STATEMENT_TYPES = ['BROADCAST', 'DESTROY', 'ISSUE', 'MINT', 'SEND'];
const STATEMENT_INDEXES = Array.from({ length: 50 }, (_, i) => 80000 + i);

// Every action_index the baseline fixture seeds.
const ACTION_INDEXES = Array.from({ length: 30 }, (_, i) => i + 1);

function cfg() {
    return { coin: 'RBTC', data: {} };
}

// The single-index and batched effect queries share an ORDER BY, so a fixture
// with one row per action proves nothing about grouping. These rows give the
// comparison teeth: several ticks under one action, two amounts under one tick,
// and two addresses at an identical tick+amount (the ORDER BY's last tie-break).
const EXTRA_CREDITS = `
    INSERT INTO credits (action_index, address_id, tick_id, amount) VALUES
    (3, 1, 2, '10.00000000'),
    (3, 3, 2, '90.00000000'),
    (3, 4, 3, '5.00000000'),
    (3, 5, 1, '1000.00000000'),
    (5, 1, 1, '2000.00000000'),
    (5, 2, 2, '7.50000000'),
    (5, 4, 2, '7.50000000')`;

const EXTRA_DEBITS = `
    INSERT INTO debits (action_index, address_id, tick_id, amount) VALUES
    (3, 2, 3, '33.00000000'),
    (3, 5, 3, '33.00000000'),
    (7, 1, 1, '12.00000000')`;

const EXTRA_ESCROWS = `
    INSERT INTO escrows (action_index, address_id, tick_id, amount) VALUES
    (7, 2, 2, '1.00000000'),
    (7, 3, 2, '2.00000000')`;

// No fee rows exist in the baseline fixture, so without these the fee leg would
// be compared only in its "absent" shape.
const EXTRA_FEES = `
    INSERT INTO fees (action_index, tick_id, amount, method, destination_id,
                      gas_cost, gas_price, xchain_amount, payment_mode,
                      native_coin_amount, native_coin, oracle_round,
                      fee_preference, status_id, fee_version) VALUES
    (3,  1, '0.00100000', 2, 2, 21000, '0.00000010', '0.00021000', 2, NULL, NULL, NULL, 2, 1, 2),
    (7,  1, '0.00050000', 1, 3, 10500, '0.00000020', '0.00021000', 1, '0.00000500', 'BTC', 7, 1, 1, 2),
    (11, 2, '0.00200000', 2, 1, 42000, '0.00000010', '0.00042000', 2, NULL, NULL, NULL, 3, 1, 1)`;

async function seedEveryHandlerType(){
    const actionRows = [];
    const typeRows = [];
    for(let slot = 0; slot < ACTION_TYPES.length; slot++){
        const type = ACTION_TYPES[slot];
        const actionId = 20000 + slot;
        const indexes = [30000 + slot * 2, 30001 + slot * 2];
        handlerIndexes.set(type, indexes);
        typeRows.push(actionId, type);
        for(const actionIndex of indexes)
            actionRows.push([actionIndex, 10, actionId, 0]);
    }
    await fixtureDb.query(
        'INSERT INTO index_actions (id, action) VALUES ' + ACTION_TYPES.map(() => '(?, ?)').join(', '),
        typeRows
    );
    await fixtureDb.query(
        'INSERT INTO actions (action_index, block_index, tx_index, tx_vout, action_id, action_format) VALUES ' +
        actionRows.map(() => '(?, ?, NULL, 0, ?, ?)').join(', '),
        actionRows.flat()
    );
}

function indexerSqlDirectory(){
    return siblingCheckout(integrationDirectory, '../../../xchain-indexer/src/sql');
}

function ddlStatements(source){
    return source.split('\n')
        .map((line) => line.slice(0, line.indexOf('--') === -1 ? line.length : line.indexOf('--')))
        .join('\n')
        .split(';')
        .map((statement) => statement.trim())
        .filter(Boolean);
}

function schemaTables(source){
    return new Set([...source.matchAll(/\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-z][a-z0-9_]*)/gi)]
        .map((match) => match[1]));
}

async function recreateOwnedHandlerTables(schemaDir){
    const golden = require('../../../fixtures/action-detail-golden.json');
    const tables = new Set();
    for(const statement of golden.statements){
        for(const match of String(statement).matchAll(/\b(?:FROM|JOIN)\s+`?([a-z][a-z0-9_]*)/gi)){
            if(fs.existsSync(path.join(schemaDir, match[1] + '.sql'))) tables.add(match[1]);
        }
    }
    const fixtureSchema = fs.readFileSync(path.join(integrationDirectory, 'fixtures', 'schema.sql'), 'utf8');
    const fixtureTables = schemaTables(fixtureSchema);
    const owned = [...tables].filter((table) => !fixtureTables.has(table)).sort();
    if(owned.length)
        await fixtureDb.query('DROP TABLE IF EXISTS ' + owned.map((table) => '`' + table + '`').join(', '));
    for(const table of owned){
        const source = fs.readFileSync(path.join(schemaDir, table + '.sql'), 'utf8');
        for(const statement of ddlStatements(source)) await fixtureDb.query(statement);
    }
}

async function seedStatementCountActions(){
    const values = [];
    for(let offset = 0; offset < STATEMENT_INDEXES.length; offset++){
        const type = STATEMENT_TYPES[offset % STATEMENT_TYPES.length];
        values.push(STATEMENT_INDEXES[offset], 20000 + ACTION_TYPES.indexOf(type));
    }
    await fixtureDb.query(
        'INSERT INTO actions (action_index, block_index, tx_index, tx_vout, action_id, action_format) VALUES ' +
        STATEMENT_INDEXES.map(() => '(?, 10, NULL, 0, ?, 0)').join(', '),
        values
    );
}

async function seedOrderedDispenserEdits(){
    const dispenserEditId = 20000 + ACTION_TYPES.indexOf('DISPENSER_EDIT');
        if(dispenserEditId >= 20000){
            for(let i = 0; i < 2; i++){
                const dispenserIndex = 11 + i;
                const early = 70000 + i * 10;
                const late = early + 1;
                await fixtureDb.query(
                    `INSERT INTO actions (action_index, block_index, tx_index, tx_vout, action_id, action_format) VALUES
                     (?, 9, NULL, 0, ?, 0), (?, 10, NULL, 0, ?, 0)`,
                    [late, dispenserEditId, early, dispenserEditId]
                );
                await fixtureDb.query(
                    `INSERT INTO dispenser_edits
                     (action_index, dispenser_action_index, give_escrow, expiration, allow_list, block_list, status_id) VALUES
                     (?, ?, '2', 200, NULL, NULL, 1), (?, ?, '1', 100, NULL, NULL, 1)`,
                    [late, dispenserIndex, early, dispenserIndex]
                );
            }
        }
}

async function seedOrderedExecuteEmissions(){
    const executeIndexes = handlerIndexes.get('EXECUTE');
        if(executeIndexes){
            for(const actionIndex of executeIndexes){
                await fixtureDb.query(
                    `INSERT INTO contract_executions
                     (action_index, contract_index, caller_id, method_name, input_params, gas_used, gas_limit,
                      status_id, error_message, emitted_count, block_index)
                     VALUES (?, 40, 1, 'ordered', '[]', 10, 100, 1, NULL, 3, 10)`,
                    [actionIndex]
                );
                await fixtureDb.query(
                    `INSERT INTO contract_emissions (execution_index, emitted_action, action_index, position) VALUES
                     (?, 'SEND', NULL, 2), (?, 'MINT', NULL, 0), (?, 'DESTROY', NULL, 1)`,
                    [actionIndex, actionIndex, actionIndex]
                );
            }
        }
}

async function seedOrderedBatchChildren(){
    const batchIndexes = handlerIndexes.get('BATCH');
        if(batchIndexes){
            const fallbackId = 20000;
            for(let i = 0; i < batchIndexes.length; i++){
                const actionIndex = batchIndexes[i];
                const txIndex = 40000 + i;
                const hashId = 40000 + i;
                const children = [60000 + i * 10, 60001 + i * 10, 60002 + i * 10];
                batchChildren.set(actionIndex, children);
                await fixtureDb.query('INSERT INTO index_transactions (id, hash) VALUES (?, ?)',
                    [hashId, String(hashId).padEnd(64, 'a')]);
                await fixtureDb.query('INSERT INTO transactions (tx_index, block_index, tx_hash_id, source_id, data) VALUES (?, 10, ?, 1, ?)',
                    [txIndex, hashId, 'BATCH|0|fixture']);
                await fixtureDb.query('UPDATE actions SET tx_index=? WHERE action_index=?', [txIndex, actionIndex]);
                await fixtureDb.query('INSERT INTO batches (action_index, status_id) VALUES (?, 1)', [actionIndex]);
                await fixtureDb.query(
                    `INSERT INTO actions (action_index, block_index, tx_index, tx_vout, action_id, action_format) VALUES
                     (?, 10, ?, 1, ?, 0), (?, 10, ?, 2, ?, 0), (?, 10, ?, 3, ?, 0)`,
                    [children[0], txIndex, fallbackId,
                     children[2], txIndex, fallbackId,
                     children[1], txIndex, fallbackId]
                );
            }
        }
}

async function seedOrderedListChildren(){
    const listIndexes = handlerIndexes.get('LIST');
        if(listIndexes){
            const listId = 20000 + ACTION_TYPES.indexOf('LIST');
            for(let i = 0; i < listIndexes.length; i++){
                const actionIndex = listIndexes[i];
                const early = 50000 + i * 10;
                const late = early + 1;
                await fixtureDb.query('INSERT INTO lists (action_index, type, edit, list_action_index, status_id) VALUES (?, 2, NULL, NULL, 1)',
                    [actionIndex]);
                await fixtureDb.query('INSERT INTO list_items (action_index, item_id) VALUES (?, 1), (?, 2)',
                    [actionIndex, actionIndex]);
                await fixtureDb.query(
                    `INSERT INTO list_metas (action_index, list_action_index, name, description, status_id) VALUES
                     (?, ?, 'late', 'late description', 1), (?, ?, 'early', 'early description', 1)`,
                    [late, actionIndex, early, actionIndex]
                );
                await fixtureDb.query(
                    `INSERT INTO actions (action_index, block_index, tx_index, tx_vout, action_id, action_format) VALUES
                     (?, 10, NULL, 0, ?, 3), (?, 10, NULL, 0, ?, 3)`,
                    [early, listId, late, listId]
                );
                await fixtureDb.query(
                    `INSERT INTO lists (action_index, type, edit, list_action_index, status_id) VALUES
                     (?, 2, 1, ?, 1), (?, 2, 1, ?, 1)`,
                    [early, actionIndex, late, actionIndex]
                );
                await fixtureDb.query(
                    `INSERT INTO list_transfers (action_index, list_action_index, destination_id) VALUES
                     (?, ?, 3), (?, ?, 2)`,
                    [late, actionIndex, early, actionIndex]
                );
            }
        }
}

async function seedOrderedHandlerChildren(){
    await seedOrderedDispenserEdits();
    await seedOrderedExecuteEmissions();
    await seedOrderedBatchChildren();
    await seedOrderedListChildren();
}

module.exports = {
    ACTION_TYPES,
    ACTION_INDEXES,
    STATEMENT_INDEXES,
    handlerIndexes,
    batchChildren,
    EXTRA_CREDITS,
    EXTRA_DEBITS,
    EXTRA_ESCROWS,
    EXTRA_FEES,
    cfg,
    configureFixture,
    indexerSqlDirectory,
    recreateOwnedHandlerTables,
    seedEveryHandlerType,
    seedStatementCountActions,
    seedOrderedHandlerChildren
};
