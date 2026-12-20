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

// The mirror copies of the anchored row-root tables are the hub's own row store, byte for
// byte, and the vendored client must accept exactly that shape: the hub tables are keyed by
// (network, row_root[, leaf_index]) and carry no surrogate id, so the client's
// AUTO_INCREMENT id assertion must not name them.

const assert = require('assert');
const crypto = require('crypto');
const fs     = require('fs');
const path   = require('path');

const mirrorTables = require('../../../../src/hub/hub_db_sync/mirror_tables.js');
const lifecycle    = require('../../../../src/hub/hub_db_sync/lifecycle.js');

const SQL_DIR = path.join(__dirname, '..', '..', '..', '..', 'src', 'sql', 'hub-mirror');

// sha256 of the hub's src/sql/anchor_root_batches.sql and anchor_root_rows.sql.
const HUB_STORE_SHA256 = {
    'anchor_root_batches.sql': '862b9ee3a7651cd9c6ab831a44e6038ebe0903b3074410d12ca1e577a03e1526',
    'anchor_root_rows.sql':    'dfffee247fc0b3a874d2d35473e554ecd7b43650040e287957277477b9b38801'
};

const ROOT_TABLES = ['anchor_root_batches', 'anchor_root_rows'];

describe('anchor root mirror tables match the hub row store', function() {
    Object.keys(HUB_STORE_SHA256).forEach(function(file) {
        it(file + ' is byte-identical to the hub table definition', function() {
            let bytes = fs.readFileSync(path.join(SQL_DIR, file));
            assert.strictEqual(crypto.createHash('sha256').update(bytes).digest('hex'), HUB_STORE_SHA256[file]);
        });
    });

    it('rows are addressed by (network, row_root, leaf_index) and carry the exact row_json', function() {
        let sql = fs.readFileSync(path.join(SQL_DIR, 'anchor_root_rows.sql'), 'utf8');
        assert.ok(/PRIMARY KEY \(network, row_root, leaf_index\)/.test(sql));
        assert.ok(/row_json\s+LONGTEXT\s+NOT NULL/.test(sql));
        assert.ok(!/\bid\s+BIGINT/i.test(sql));
    });

    it('the client does not demand an AUTO_INCREMENT id on id-less tables', function() {
        ROOT_TABLES.forEach(function(table) {
            assert.ok(mirrorTables.MIRRORED_TABLES.includes(table), table + ' is mirrored');
            assert.ok(!mirrorTables.AUTO_INCREMENT_ID_TABLES.includes(table), table + ' has no id column to assert');
        });
    });

    it('every AUTO_INCREMENT id table declares that id in its mirror DDL', function() {
        mirrorTables.AUTO_INCREMENT_ID_TABLES.forEach(function(table) {
            let sql = fs.readFileSync(path.join(SQL_DIR, table + '.sql'), 'utf8');
            assert.ok(/^\s*`?id`?\s[^\n,]*AUTO_INCREMENT/im.test(sql), table + ' declares id AUTO_INCREMENT');
        });
    });

    it('startup id assertion never probes the id-less root tables', async function() {
        let probed = [];
        let hubDb = {
            doQuery: async function(sql) {
                probed.push(sql);
                return [{ Field: 'id', Extra: 'auto_increment' }];
            }
        };
        await lifecycle.assertAutoIncrementMirrorIds.call({ hubDb });
        assert.ok(probed.length > 0);
        ROOT_TABLES.forEach(function(table) {
            assert.ok(!probed.some(function(sql) { return sql.indexOf(table) !== -1; }), table + ' was probed');
        });
    });
});
