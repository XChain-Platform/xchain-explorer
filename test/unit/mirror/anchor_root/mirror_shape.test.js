'use strict';

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// The mirror copies of the anchored row-root tables carry the hub row store's columns, id
// included: the hub pages them by that AUTO_INCREMENT id, so the vendored client asserts it
// at startup like every other id-paged mirror table. Leaf text is utf8mb4 with a binary
// collation so a stored row_json hashes to the same leaf the hub committed.

const assert = require('assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');

const mirrorTables = require('../../../../src/hub/hub_db_sync/mirror_tables.js');
const lifecycle    = require('../../../../src/hub/hub_db_sync/lifecycle.js');

const SQL_DIR = path.join(__dirname, '..', '..', '..', '..', 'src', 'sql', 'hub-mirror');

// sha256 of xchain-indexer src/sql/anchor_root_batches.sql and anchor_root_rows.sql, the
// canonical mirror definitions these copies are vendored from.
const MIRROR_SQL_SHA256 = {
    'anchor_root_batches.sql': '5a2e5ee867539b4348183ad1342e54bc244292ac71d4fbc31ffc2d40b743775b',
    'anchor_root_rows.sql':    'b29c8f3a29940e94e7da49a0906226b85687df817ccc48930bade9aea08937bc'
};

// The hub row store's columns in order, as its mirror feed serves them.
const HUB_COLUMNS = {
    anchor_root_batches: ['id', 'network', 'row_root', 'author', 'batch_seq', 'row_count', 'match_count',
        'body_json', 'status', 'anchor_txid', 'doge_block', 'created_at', 'updated_at'],
    anchor_root_rows: ['id', 'network', 'row_root', 'leaf_index', 'kind', 'row_key', 'row_json', 'leaf_hash']
};

const ROOT_TABLES = ['anchor_root_batches', 'anchor_root_rows'];

function columnLines(sql) {
    let open = sql.indexOf('(');
    let close = sql.lastIndexOf(')');
    return sql.slice(open + 1, close).split('\n').map(function(line) { return line.trim(); })
        .filter(function(line) { return /^[a-z_]+\s/.test(line) && !/^(PRIMARY|UNIQUE|KEY)\b/.test(line); });
}

describe('anchor root mirror tables match the hub row store', function() {
    Object.keys(MIRROR_SQL_SHA256).forEach(function(file) {
        it(file + ' is byte-identical to the canonical mirror definition', function() {
            let bytes = fs.readFileSync(path.join(SQL_DIR, file));
            assert.strictEqual(crypto.createHash('sha256').update(bytes).digest('hex'), MIRROR_SQL_SHA256[file]);
        });
    });

    ROOT_TABLES.forEach(function(table) {
        it(table + ' declares the hub columns in the hub order', function() {
            let sql = fs.readFileSync(path.join(SQL_DIR, table + '.sql'), 'utf8');
            let names = columnLines(sql).map(function(line) { return line.split(/\s+/)[0]; });
            assert.deepStrictEqual(names, HUB_COLUMNS[table]);
            assert.ok(/^\s*id\s+BIGINT UNSIGNED\s+NOT NULL AUTO_INCREMENT,/m.test(sql), table + ' id');
            assert.ok(/UNIQUE KEY uq_anchor_root_(batch|row)_id \(id\)/.test(sql), table + ' unique id');
        });
    });

    it('rows are addressed by (network, row_root, leaf_index) and keep exact leaf text', function() {
        let sql = fs.readFileSync(path.join(SQL_DIR, 'anchor_root_rows.sql'), 'utf8');
        assert.ok(/PRIMARY KEY \(network, row_root, leaf_index\)/.test(sql));
        assert.ok(/row_json\s+LONGTEXT\s+CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL/.test(sql));
        assert.ok(/row_key\s+VARCHAR\(512\)\s+CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL/.test(sql));
        let batches = fs.readFileSync(path.join(SQL_DIR, 'anchor_root_batches.sql'), 'utf8');
        assert.ok(/body_json\s+LONGTEXT\s+CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL/.test(batches));
    });

    it('the client pages both root tables by their id and asks for batch pages of ten', function() {
        ROOT_TABLES.forEach(function(table) {
            assert.ok(mirrorTables.MIRRORED_TABLES.includes(table), table + ' is mirrored');
            assert.ok(mirrorTables.AUTO_INCREMENT_ID_TABLES.includes(table), table + ' asserts its id');
        });
        assert.strictEqual(mirrorTables.snapshotPageLimit('anchor_root_batches', 10000), 10);
        assert.strictEqual(mirrorTables.snapshotPageLimit('anchor_root_rows', 10000), 10000);
    });

    it('every AUTO_INCREMENT id table declares that id in its mirror DDL', function() {
        mirrorTables.AUTO_INCREMENT_ID_TABLES.forEach(function(table) {
            let sql = fs.readFileSync(path.join(SQL_DIR, table + '.sql'), 'utf8');
            assert.ok(/^\s*`?id`?\s[^\n,]*AUTO_INCREMENT/im.test(sql), table + ' declares id AUTO_INCREMENT');
        });
    });

    it('startup id assertion probes both root tables', async function() {
        let probed = [];
        let hubDb = {
            doQuery: async function(sql) {
                probed.push(sql);
                return [{ Field: 'id', Extra: 'auto_increment' }];
            }
        };
        await lifecycle.assertAutoIncrementMirrorIds.call({ hubDb });
        ROOT_TABLES.forEach(function(table) {
            assert.ok(probed.some(function(sql) { return sql.indexOf(table) !== -1; }), table + ' was not probed');
        });
    });
});
