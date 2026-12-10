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
 *
 * Unit coverage for the bounded block statistics reader.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const proxyquire = require('proxyquire');
const sinon = require('sinon');
const { expect } = require('chai');

const Utility = require('../../../../../src/lib/utility.js');
const { createConfigInfoStub } = require('../../../../fixtures/mock-config.js');
const { makeConfig } = require('../../../../fixtures/mock-query-args.js');
const { siblingCheckout, skipOrFail } = require('../../../../helpers/sibling_checkout.js');
const blockStatsMethods = require('../../../../../src/db/readers/entities/block_stats.js');

const Database = proxyquire('../../../../../src/db/index.js', {
    './connection.js': proxyquire('../../../../../src/db/connection.js', { mariadb: { createPool: () => ({}) } })
});

describe('getBlockStats composition', function(){
    it('reaches Database.prototype through the entity reader composition', function(){
        expect(Database.prototype).to.have.property('getBlockStats')
            .that.equals(blockStatsMethods.getBlockStats);
    });
});

function flat(sql){
    return String(sql).replace(/\s+/g, ' ').trim();
}

function config(){
    return makeConfig({ coin: 'TBTC', type: 'api', data: { method: 'getBlockStats', search: null } });
}

function makeDb(rows){
    const configInfo = createConfigInfoStub();
    const db = new Database({ configInfo, util: new Utility(configInfo), hubOperational: null });
    Object.defineProperty(db, 'getBlockStats',
        Object.getOwnPropertyDescriptor(blockStatsMethods, 'getBlockStats'));
    db.doQuery = sinon.stub().resolves(rows);
    return db;
}

async function read(rows){
    const db = makeDb(rows);
    const [body] = await db.getBlockStats(config());
    return { db, body };
}

function fullWindow(endSpan = 58800){
    return Array.from({ length: 101 }, (_, offset) => ({
        block_index: String(165028 - offset),
        block_time: String(1764900000 - Math.round(endSpan * offset / 100))
    }));
}

describe('getBlockStats bounded statement', function(){
    it('issues the same one argument-free statement for short and full windows', async function(){
        const statements = [];
        for(const rows of [fullWindow().slice(0, 3), fullWindow()]){
            const { db } = await read(rows);
            expect(db.doQuery.callCount).to.equal(1);
            const call = db.doQuery.firstCall;
            statements.push(flat(call.args[1]));
            expect(call.args[2]).to.deep.equal([]);
        }
        expect(statements[0]).to.equal(statements[1]);
        expect(statements[0]).to.equal('SELECT b1.block_index, b1.block_time FROM blocks b1 '
            + 'ORDER BY b1.block_index DESC LIMIT 101');
    });
});

describe('getBlockStats response', function(){
    it('returns the zero tip and a collapsed window for an empty chain', async function(){
        const { db, body } = await read([]);
        expect(db.doQuery.callCount).to.equal(1);
        expect(body).to.deep.equal({
            coin: 'TBTC', tip: { block: 0, time: 0 },
            window: { blocks: 0, from_block: 0, to_block: 0, from_time: 0, to_time: 0 },
            avg_block_seconds: null
        });
    });

    it('collapses a one-row window onto its numeric tip and keeps the average null', async function(){
        const { body } = await read([{ block_index: '7', block_time: null }]);
        expect(body.tip).to.deep.equal({ block: 7, time: 0 });
        expect(body.window).to.deep.equal({
            blocks: 0, from_block: 7, to_block: 7, from_time: 0, to_time: 0
        });
        expect(body.avg_block_seconds).to.equal(null);
    });

    it('returns the exact 101-row example with keys in the specified order', async function(){
        const { body } = await read(fullWindow());
        expect(Object.keys(body)).to.deep.equal(['coin', 'tip', 'window', 'avg_block_seconds']);
        expect(Object.keys(body.window)).to.deep.equal([
            'blocks', 'from_block', 'to_block', 'from_time', 'to_time'
        ]);
        expect(body).to.deep.equal({
            coin: 'TBTC', tip: { block: 165028, time: 1764900000 },
            window: {
                blocks: 100, from_block: 164928, to_block: 165028,
                from_time: 1764841200, to_time: 1764900000
            },
            avg_block_seconds: 588
        });
    });
});

describe('getBlockStats average', function(){
    it('rounds a 58799-second span over 100 heights to one decimal', async function(){
        const { body } = await read(fullWindow(58799));
        expect(body.avg_block_seconds).to.equal(588);
    });

    it('measures skipped heights from endpoint indexes instead of row count', async function(){
        const { body } = await read([
            { block_index: 1000, block_time: 2000 },
            { block_index: 990, block_time: 1000 }
        ]);
        expect(body.window.blocks).to.equal(10);
        expect(body.avg_block_seconds).to.equal(100);
    });

    it('returns null for zero and negative endpoint time spans', async function(){
        for(const oldestTime of [2000, 3000]){
            const { body } = await read([
                { block_index: 11, block_time: 2000 },
                { block_index: 10, block_time: oldestTime }
            ]);
            expect(body.avg_block_seconds).to.equal(null);
        }
    });

    it('uses only the endpoint times when interior block times are out of order', async function(){
        const { body } = await read([
            { block_index: 12, block_time: 1200 },
            { block_index: 11, block_time: 9000 },
            { block_index: 10, block_time: 1000 }
        ]);
        expect(body.window).to.deep.include({ blocks: 2, from_time: 1000, to_time: 1200 });
        expect(body.avg_block_seconds).to.equal(100);
    });
});

describe('getBlockStats SQL against indexer DDL', function(){
    const ddl = path.join(__dirname, '..', '..', '..', '..', '..', '..',
        'xchain-indexer', 'src', 'sql', 'blocks.sql');

    it('names only columns present on the real blocks table', async function(){
        const verdict = siblingCheckout(__dirname, ddl);
        if(!verdict.usable) return skipOrFail(this, verdict, 'the block-stats SQL schema guard');
        const source = fs.readFileSync(ddl, 'utf8');
        const table = source.match(/CREATE TABLE blocks \(([\s\S]*?)\)\s*(?:ENGINE|;)/);
        expect(table, 'blocks CREATE TABLE').to.not.equal(null);
        const columns = new Set(table[1].split('\n').map(line => line.trim())
            .filter(line => /^[a-z_]+\s/i.test(line)).map(line => line.split(/\s+/)[0]));
        const { db } = await read(fullWindow().slice(0, 2));
        const sql = String(db.doQuery.firstCall.args[1]);
        const names = Array.from(sql.matchAll(/\bb1\.(\w+)\b/g), match => match[1]);
        expect(names).to.not.be.empty;
        for(const name of names) expect(columns.has(name), 'blocks.' + name).to.equal(true);
    });
});
