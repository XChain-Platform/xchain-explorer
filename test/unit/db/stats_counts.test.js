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
 **********************************************************************/

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { readStatsCounts, readTopCounts } = require('../../../src/db/stats_counts.js');

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

describe('shared stats_counts reader', function(){
    it('reads any mix of scopes, pairs and ranges in one statement', async function(){
        const db = { doQuery: sinon.stub().resolves([
            { scope: 'total', bucket: 'tokens', value: '33', last_index: '164400' },
            { scope: 'volume', bucket: '0007', value: '900719925474099312345', last_index: '164399' }
        ]) };
        const result = await readStatsCounts(db, {}, {
            scopes: ['network', 'market'],
            pairs: [{ scope: 'total', bucket: 'tokens' }, { scope: 'total', bucket: 'actions' }],
            ranges: [{ scope: 'volume', from: '0007' }, { scope: 'daily', from: '0010' }]
        });

        expect(db.doQuery.callCount).to.equal(1);
        const [config, sql, args] = db.doQuery.firstCall.args;
        expect(config).to.deep.equal({});
        expect(flat(sql)).to.equal('SELECT scope, bucket, value, last_index FROM stats_counts WHERE ' +
            'scope IN (?,?) OR (scope=? AND bucket=?) OR (scope=? AND bucket=?) OR ' +
            '(scope=? AND bucket >= ?) OR (scope=? AND bucket >= ?)');
        expect(args).to.deep.equal([
            'network', 'market', 'total', 'tokens', 'total', 'actions',
            'volume', '0007', 'daily', '0010'
        ]);
        expect(result).to.deep.equal({
            values: {
                total: { tokens: '33' },
                volume: { '0007': '900719925474099312345' }
            },
            lastIndex: {
                total: { tokens: '164400' },
                volume: { '0007': '164399' }
            }
        });
        expect(result.values.total).to.not.have.property('actions');
    });

    it('does not issue an unbounded statement for an empty request', async function(){
        const db = { doQuery: sinon.stub() };
        expect(await readStatsCounts(db, {}, {})).to.deep.equal({ values: {}, lastIndex: {} });
        expect(db.doQuery.called).to.equal(false);
    });
});

describe('shared stats_counts reader', function(){

    it('orders top counters by value and the requested tie column', async function(){
        const db = { doQuery: sinon.stub().resolves([]) };
        await readTopCounts(db, {}, { scope: 'holders', limit: 10 });
        await readTopCounts(db, {}, { scope: 'activity', limit: 4, ties: 'last_index', from: '12' });

        expect(db.doQuery.callCount).to.equal(2);
        expect(flat(db.doQuery.firstCall.args[1])).to.equal(
            'SELECT bucket, value, last_index FROM stats_counts WHERE scope=? ' +
            'ORDER BY value DESC, bucket DESC LIMIT ?');
        expect(db.doQuery.firstCall.args[2]).to.deep.equal(['holders', 10]);
        expect(flat(db.doQuery.secondCall.args[1])).to.equal(
            'SELECT bucket, value, last_index FROM stats_counts WHERE scope=? AND value >= ? ' +
            'ORDER BY value DESC, last_index DESC LIMIT ?');
        expect(db.doQuery.secondCall.args[2]).to.deep.equal(['activity', '12', 4]);
    });

    it('rejects a tie column that cannot be a fixed SQL identifier', async function(){
        const db = { doQuery: sinon.stub() };
        let error;
        try { await readTopCounts(db, {}, { scope: 'x', limit: 1, ties: 'value; DROP TABLE blocks' }); }
        catch(err){ error = err; }
        expect(error).to.be.instanceOf(Error);
        expect(db.doQuery.called).to.equal(false);
    });
});
