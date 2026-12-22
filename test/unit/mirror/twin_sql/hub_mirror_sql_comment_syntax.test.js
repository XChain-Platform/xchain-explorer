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
 * Every vendored hub-mirror table file must reach the server as a statement the
 * server parses.
 *
 * WHY THIS FILE EXISTS. MariaDB reads `--` as a line comment only when a space
 * or control character follows it, so `--****` is no comment: it is two minus
 * signs and a star. The loader here (HubDbSync.ensureTables, vendored from the
 * indexer) strips line comments with that same server rule, so a license banner
 * written `--***...` survived into the first CREATE TABLE and the self-synced
 * mirror could not create its tables. The indexer's own loader strips any `--`
 * to the end of the line, which is why the same banner never failed there and
 * the defect only showed on the explorer. The SQL-twin conformance suites
 * split on a bare `--` too, so they could not see it either.
 *
 * Each file is fed to the real ensureTables on its own, with a recording stand
 * in for the database, and every statement it emits is scanned by a separate
 * tokenizer that applies the server's comment rule. The real-server twin of
 * this check is test/conformance/hub_mirror_ensure_tables_real_db.test.js.
 ********************************************************************/

'use strict';

const assert = require('node:assert/strict');
const fs     = require('fs');
const os     = require('os');
const path   = require('path');

const { ensureTables } = require('../../../../src/hub/hub_db_sync/ensure_tables.js');

const MIRROR_SQL = path.join(__dirname, '..', '..', '..', '..', 'src', 'sql', 'hub-mirror');

// A `--` that opens no comment on the server: outside any quote or block
// comment, not followed by whitespace or a control character, and not at the end
// of the text. Returns the offending line numbers (1-based).
function dashesThatOpenNoComment(sql) {
    const bad = [];
    let quote = null;
    let line = 1;
    for (let i = 0; i < sql.length; i++) {
        const ch = sql[i];
        if (ch === '\n') line++;
        if (quote) {
            if (ch === '\\' && quote !== '`') { i++; continue; }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') { quote = ch; continue; }
        if (ch === '/' && sql[i + 1] === '*') {
            const end = sql.indexOf('*/', i + 2);
            const stop = end === -1 ? sql.length : end + 1;
            for (let j = i; j <= stop && j < sql.length; j++) if (sql[j] === '\n') line++;
            i = stop;
            continue;
        }
        if (ch === '#') {
            while (i < sql.length && sql[i] !== '\n') i++;
            line++;
            continue;
        }
        if (ch === '-' && sql[i + 1] === '-') {
            const after = sql[i + 2];
            if (after !== undefined && !/[\s\x00-\x1F\x7F]/.test(after)) bad.push(line);
            while (i < sql.length && sql[i] !== '\n') i++;
            line++;
        }
    }
    return bad;
}

function recordingDb() {
    const seen = [];
    return {
        seen,
        async doQuery(sql) {
            if (/^SHOW TABLES LIKE/i.test(sql)) return [];
            if (/@@SESSION\.sql_mode/i.test(sql)) return [{ sql_mode: '' }];
            seen.push(sql);
            return [];
        }
    };
}

const files = fs.readdirSync(MIRROR_SQL).filter((f) => f.endsWith('.sql')).sort();

describe('hub-mirror twin SQL: comment syntax the server accepts @regression', function () {
    let scratch;

    before(function () {
        scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-explorer-mirror-sql-'));
    });

    after(function () {
        fs.rmSync(scratch, { recursive: true, force: true });
    });

    it('names the vendored twins it checks', function () {
        assert.ok(files.length >= 14, 'only ' + files.length + ' twin files found in ' + MIRROR_SQL);
    });

    it('the scanner flags a banner rule written without a separating space', function () {
        assert.deepEqual(dashesThatOpenNoComment('--****\nCREATE TABLE t (a INT);\n'), [1]);
        assert.deepEqual(dashesThatOpenNoComment('-- ****\n--\nCREATE TABLE t (a INT); -- tail\n'), []);
        assert.deepEqual(dashesThatOpenNoComment("SELECT '--x', `a--b`; /* --x */\n"), []);
    });

    for (const file of files) {
        it(file + ': no comment marker the server would read as SQL', function () {
            const text = fs.readFileSync(path.join(MIRROR_SQL, file), 'utf8');
            assert.deepEqual(dashesThatOpenNoComment(text), [],
                file + ' has a `--` with no space after it; the server does not treat it as a comment');
        });

        it(file + ': ensureTables sends the server only well-formed CREATE statements', async function () {
            const dir = path.join(scratch, file.slice(0, -'.sql'.length));
            fs.mkdirSync(dir);
            fs.copyFileSync(path.join(MIRROR_SQL, file), path.join(dir, file));
            const db = recordingDb();
            await ensureTables(db, dir);
            assert.ok(db.seen.length > 0, 'no statement reached the database for ' + file);
            for (const statement of db.seen) {
                assert.match(statement, /^(CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)|ALTER\s+TABLE)\b/i,
                    file + ' sent a statement that does not open with DDL: ' + statement.slice(0, 60));
                assert.deepEqual(dashesThatOpenNoComment(statement), [],
                    file + ' sent a statement holding a bare `--`: ' + statement.slice(0, 60));
            }
        });
    }
});
