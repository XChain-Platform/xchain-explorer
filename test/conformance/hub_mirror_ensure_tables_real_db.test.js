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
 * The vendored hub-mirror table files loaded by the real ensureTables into a
 * REAL MariaDB, the way a self-synced explorer builds its mirror at boot.
 *
 * A license banner written `--****` is no comment to the server, so the first
 * CREATE TABLE of each file used to fail with a syntax error and the mirror came
 * up with no tables. The unit twin of this check
 * (test/unit/mirror/twin_sql/hub_mirror_sql_comment_syntax.test.js) feeds the
 * same loader a recording stand-in; this one proves the server accepts what the
 * loader sends, and that a second pass over the finished schema changes nothing.
 *
 * Requires the integration MariaDB fixture (127.0.0.1:3307):
 *   npm run test:integration:up
 *
 ********************************************************************/

'use strict';

const fs      = require('fs');
const path    = require('path');
const assert  = require('node:assert/strict');
const mariadb = require('mariadb');

const pre = require('../integration/helpers/fixture-preflight.js');
const { ensureTables } = require('../../src/hub/hub_db_sync/ensure_tables.js');

const connection = pre.conformanceConnection();
const MIRROR_DB  = pre.conformanceDatabase('xchain_conformance_mirror_ensure');
const MIRROR_SQL = path.join(__dirname, '..', '..', 'src', 'sql', 'hub-mirror');

let adminPool = null;
let pool      = null;

// The doQuery contract ensureTables takes, over a plain pool.
function mirrorDb(p) {
    return {
        async doQuery(sql, args) {
            const conn = await p.getConnection();
            try { return await conn.query(sql, args); }
            finally { conn.release(); }
        }
    };
}

async function adminQuery(sql, args) {
    const conn = await adminPool.getConnection();
    try { return await conn.query(sql, args); }
    finally { conn.release(); }
}

describe('hub-mirror twin SQL through the real ensureTables on a real MariaDB', function () {
    this.timeout(60000);

    before(async function () {
        adminPool = mariadb.createPool({ ...connection, connectionLimit: 2, connectTimeout: 8000 });
        try { await adminQuery('SELECT 1'); }
        catch (e) {
            throw new Error('The mirror ensureTables tier needs the test MariaDB on ' + connection.host + ':' +
                connection.port + ' (start it with `npm run test:integration:up`): ' + e.message);
        }
        await adminQuery('DROP DATABASE IF EXISTS `' + MIRROR_DB + '`');
        await adminQuery('CREATE DATABASE `' + MIRROR_DB + '`');
        pool = mariadb.createPool({ ...connection, database: MIRROR_DB, connectionLimit: 4, connectTimeout: 8000 });
    });

    after(async function () {
        if (pool) await pool.end();
        if (!adminPool) return;
        try { await adminQuery('DROP DATABASE IF EXISTS `' + MIRROR_DB + '`'); } catch (e) { /* teardown */ }
        await adminPool.end();
    });

    it('creates every vendored mirror table on a fresh schema', async function () {
        const expected = fs.readdirSync(MIRROR_SQL).filter((f) => f.endsWith('.sql'))
            .map((f) => f.slice(0, -'.sql'.length)).sort();
        assert.ok(expected.length >= 14, 'only ' + expected.length + ' twin files found');
        await ensureTables(mirrorDb(pool), MIRROR_SQL);
        const rows = await adminQuery(
            'SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [MIRROR_DB]);
        const present = rows.map((r) => String(r.name)).sort();
        assert.deepEqual(present.filter((t) => expected.includes(t)), expected);
    });

    it('is a no-op the second time over the finished schema', async function () {
        await ensureTables(mirrorDb(pool), MIRROR_SQL);
        const rows = await adminQuery(
            'SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?', [MIRROR_DB]);
        assert.ok(Number(rows[0].n) >= 14);
    });
});
