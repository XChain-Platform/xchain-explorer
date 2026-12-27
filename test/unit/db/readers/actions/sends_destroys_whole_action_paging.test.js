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

const assert = require('assert');
const transfers = require('../../../../../src/db/readers/action_lists/transfers.js');
const tokens = require('../../../../../src/db/readers/action_lists/tokens.js');
const { firstLastSql, stopSql } = require('../../../../../src/db/query_sql/offset_boundaries.js');

function config(method, apiOffset = 0, type = 'api', query = {}){
    return {
        type,
        data: {
            method,
            search: 'address-1',
            type: 'address',
            query,
            sql: {
                order: 'DESC',
                limit: 2,
                apiOffset,
                where: {
                    data: 'm.action_index IS NOT NULL AND a2.address=?',
                    offset: ' AND m.action_index < ?',
                    offsetArgs: [50]
                }
            }
        }
    };
}

function boundaryContext(method){
    return {
        method,
        type: 'address',
        table: method.slice(3).toLowerCase(),
        where: '',
        hCursor: 'a1.action_index',
        hSource: 'actions a1',
        pagesOverBlocks: false,
        includeListMetaRenames: false
    };
}

async function assertWholeActionSelection(method, reader, cte){
    const cfg = config(method);
    if(method=='getSends'){
        cfg.data.type = 'token';
        cfg.data.sql.where.data = 't3.tick=?';
    }
    const [query, , count] = await reader.call({}, cfg);

    if(method=='getSends'){
        assert.match(query, /^WITH send_filter AS/);
        assert.match(query, /page_actions AS \([\s\S]*SELECT DISTINCT m\.action_index FROM sends m/);
        assert.match(query, /ORDER BY m\.action_index DESC[\s\S]*LIMIT 2\)/);
        assert.match(query, /INNER JOIN page_actions p ON \(p\.action_index=m\.action_index\)/);
        // Totals come from one GROUP BY pass; partition-wide window aggregates grew
        // quadratically with legs on MariaDB and timed out the TBTC sends page.
        assert.match(query, /leg_totals AS \([\s\S]*COUNT\(\*\) AS legs_total[\s\S]*GROUP BY m\.action_index\)/);
        assert.match(query, /SUM\(CAST\(m\.amount AS DECIMAL\(65,18\)\)\) AS amount_sum/);
        assert.match(query, /MIN\(t3\.tick\) AS min_tick, MAX\(t3\.tick\) AS max_tick/);
        assert.match(query, /INNER JOIN leg_totals g ON \(g\.action_index=m\.action_index\)/);
        assert.doesNotMatch(query, /(COUNT\(\*\)|SUM\([^)]*\)\)|MIN\([^)]*\)|MAX\([^)]*\)) OVER/);
        assert.match(query, /AS leg_total/);
        assert.match(query, /AS mixed_tokens/);
        assert.match(query, /ROW_NUMBER\(\) OVER \(PARTITION BY m\.action_index ORDER BY m\.leg_ordinal ASC\) AS leg_rank/);
        assert.match(query, /WHERE m\.leg_rank <= 10/);
        assert.doesNotMatch(query, /filtered_sends/);
    } else {
        assert.match(query, /^SELECT m\.action, m\.action_index/);
        assert.match(query, new RegExp('WITH ' + cte + ' AS'));
        assert.match(query, /SELECT DISTINCT action_index[\s\S]*LIMIT 2\s*\)/);
        assert.match(query, new RegExp('FROM\\s+' + cte + ' m[\\s\\S]*page_actions p'));
    }
    assert.match(query, /ORDER BY m\.action_index DESC, m\.leg_ordinal ASC/);
    assert.doesNotMatch(query, /page_actions p[\s\S]*LIMIT 2/);
    assert.match(count, /count\(DISTINCT m\.action_index\) as total/);
}

describe('SEND and DESTROY whole-action paging', () => {
    for(const [method, reader, cte] of [
        ['getSends', transfers.getSends, 'filtered_sends'],
        ['getDestroys', tokens.getDestroys, 'filtered_destroys']
    ]){
        it(method + ' limits distinct actions and returns every selected leg', async () => {
            await assertWholeActionSelection(method, reader, cte);
        });

        it(method + ' applies API offsets to actions instead of legs', async () => {
            const cfg = config(method, 4);
            const [query] = await reader.call({}, cfg);

            assert.match(query, /LIMIT 2 OFFSET 4/);
            assert.strictEqual(cfg.data.sql.apiOffset, 0);
            assert.strictEqual(cfg.data.offset.start, true);
        });

        it(method + ' applies raw explorer starts to actions instead of returning the first page', async () => {
            const cfg = config(method, 0, 'explorer', { start: '999999', length: '10' });
            const [query] = await reader.call({}, cfg);

            assert.match(query, /LIMIT 2 OFFSET 100000/);
            assert.notStrictEqual(cfg.data.offset.start, true);
        });

        it(method + ' uses cursor predicates instead of explorer starts for next pages', async () => {
            const cfg = config(method, 0, 'explorer', { start: '10', length: '2' });
            cfg.data.offset = { start: 50, action: 'next' };
            const [query] = await reader.call({}, cfg);

            assert.match(query, /LIMIT 2\s*\)/);
        });

        it(method + ' de-duplicates action cursors in first, last, and stop boundaries', () => {
            const ctx = boundaryContext(method);
            const firstLast = firstLastSql(ctx, 'DESC', 3);
            const stop = stopSql(ctx, '', 'DESC', 3);

            assert.match(firstLast, /SELECT\s+DISTINCT m\.action_index as offset_index/);
            assert.match(stop, /SELECT\s+DISTINCT m\.action_index as offset_index/);
        });
    }

    it('leaves single-row action boundaries unchanged', () => {
        const ctx = boundaryContext('getMints');
        assert.doesNotMatch(firstLastSql(ctx, 'DESC', 3), /DISTINCT m\.action_index/);
        assert.doesNotMatch(stopSql(ctx, '', 'DESC', 3), /DISTINCT m\.action_index/);
    });
});

// A replica from before leg_ordinal existed must still list SEND and DESTROY rows: the
// list reads probe the column like the detail read does, instead of failing with 1054.
describe('SEND and DESTROY lists against a replica without leg_ordinal', () => {
    // A db whose schema probe reports whether the table carries leg_ordinal.
    function probedDb(hasColumn){
        const probes = [];
        return { probes, async doQuery(_cfg, text, args){
            probes.push({ text, args });
            return hasColumn ? [{ COLUMN_NAME: 'leg_ordinal' }] : [];
        } };
    }

    for(const [method, reader, table] of [
        ['getSends', transfers.getSends, 'sends'],
        ['getDestroys', tokens.getDestroys, 'destroys']
    ]){
        it(method + ' remains complete when the replica lacks leg_ordinal', async () => {
            const db = probedDb(false);
            const cfg = Object.assign(config(method), { coin: 'BTC' });
            const [query] = await reader.call(db, cfg);

            assert.strictEqual(db.probes.length, 1);
            assert.match(db.probes[0].text, /information_schema\.COLUMNS/);
            assert.deepStrictEqual(db.probes[0].args, [table, 'leg_ordinal']);
            if(method=='getSends'){
                assert.match(query, /page_actions AS \([\s\S]*SELECT DISTINCT (?:m\.)?action_index/);
                assert.match(query, /LIMIT 2\)/);
                assert.match(query, /INNER JOIN page_actions p ON \(p\.action_index=m\.action_index\)/);
                assert.doesNotMatch(query, /ORDER BY 0/);
                assert.doesNotMatch(query, /ROW_NUMBER\(\)/);
                assert.doesNotMatch(query, /leg_rank <= 10/);
            } else {
                assert.match(query, /s1\.status, 0 AS leg_ordinal\s+FROM/);
                assert.doesNotMatch(query, /m1\.memo, s1\.status, m\.leg_ordinal/);
            }
        });

        it(method + ' selects the stored leg_ordinal when the replica has the column', async () => {
            const db = probedDb(true);
            const cfg = Object.assign(config(method), { coin: 'BTC' });
            const [query] = await reader.call(db, cfg);

            assert.match(query, method=='getSends'
                ? /s1\.status, m\.leg_ordinal AS leg_ordinal\s+FROM/
                : /s1\.status, m\.leg_ordinal\s+FROM/);
            assert.doesNotMatch(query, /0 AS leg_ordinal/);
            assert.match(query, /ORDER BY m\.action_index DESC, m\.leg_ordinal ASC/);
        });
    }
});
