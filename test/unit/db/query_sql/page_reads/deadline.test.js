// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const proxyquire = require('proxyquire');
const methods = proxyquire('../../../../../src/db/connection.js', { mariadb: {} });
const { READ_DEADLINE } = require('../../../../../src/db/query_sql/page_reads/reader.js');
const { cachedPageRead } = require('../../../../../src/db/query_sql/page_reads/cache.js');

function setup(){
    const connection = { query: sinon.stub().resolves([]), release: sinon.spy(), destroy: sinon.spy() };
    const pool = { getConnection: sinon.stub().resolves(connection) };
    const db = Object.assign(Object.create(methods), { util: { isNull: (value) => value == null },
        configInfo: { env: {} }, pools: { BTC: { pool, config: { queryTimeout: 30000 } } } });
    const config = { coin: 'BTC', [READ_DEADLINE]: Date.now() + 10000 };
    const read = () => db.doQuery(config, 'SELECT 1', [], null, { suppressErrorLog: true });
    return { db, connection, pool, config, read };
}

describe('database deadlines for dispenser page reads', function(){
    let clock;
    beforeEach(() => { clock = sinon.useFakeTimers({ now: 1000 }); });
    afterEach(() => clock.restore());

    it('passes a ten-second server timeout and reduces it by time already spent', async () => {
        const { connection, read } = setup();
        await read();
        expect(connection.query.firstCall.args[0]).to.deep.equal({ sql: 'SELECT 1', timeout: 10000 });
        clock.tick(4500);
        await read();
        expect(connection.query.secondCall.args[0]).to.deep.equal({ sql: 'SELECT 1', timeout: 5500 });
    });

    it('destroys a stalled statement at the page deadline instead of releasing it', async () => {
        const { connection, read } = setup();
        connection.query.returns(new Promise(() => {}));
        const done = read().catch((error) => error);
        await clock.tickAsync(10000);
        const error = await done;
        expect(error.name).to.equal('DbQueryError');
        expect(error.cause.code).to.equal('DB_DEADLINE_EXCEEDED');
        expect(connection.destroy.callCount).to.equal(1);
        expect(connection.release.callCount).to.equal(0);
    });

    it('abandons a stalled acquisition and destroys any connection arriving late', async () => {
        const { connection, pool, read } = setup();
        let finish;
        pool.getConnection.returns(new Promise((resolve) => { finish = resolve; }));
        const done = read().catch((error) => error);
        await clock.tickAsync(10000);
        expect((await done).name).to.equal('DbQueryError');
        finish(connection);
        await clock.tickAsync(0);
        expect(connection.destroy.callCount).to.equal(1);
        expect(connection.query.callCount).to.equal(0);
    });

    it('does not start another statement after the request budget is exhausted', async () => {
        const { pool, read } = setup();
        clock.tick(10000);
        const error = await read().catch((reason) => reason);
        expect(error.name).to.equal('DbQueryError');
        expect(pool.getConnection.callCount).to.equal(0);
    });
});

describe('original statement limits outside shared dispenser work', function(){
    let clock;
    beforeEach(() => { clock = sinon.useFakeTimers({ now: 1000 }); });
    afterEach(() => clock.restore());

    for(const method of ['getAddress', 'getAction']){
        it('keeps the thirty-second statement limit for ' + method, async () => {
            const { db, config, connection, read } = setup();
            delete config[READ_DEADLINE];
            config.data = { method };
            connection.query.callsFake(() => new Promise((resolve) => setTimeout(() => resolve([]), 11000)));
            const slow = cachedPageRead(db, config, read).catch((error) => error);
            await clock.tickAsync(11000);
            expect(await slow).to.deep.equal([]);
            expect(connection.query.firstCall.args[0]).to.equal('SELECT 1');
            connection.query.returns(new Promise(() => {}));
            const stalled = cachedPageRead(db, config, read).catch((error) => error);
            await clock.tickAsync(30000);
            expect((await stalled).cause.code).to.equal('DB_DEADLINE_EXCEEDED');
        });
    }

    it('restores the original statement limit for a waiter after a shared failure', async () => {
        const { db, connection } = setup();
        db.resultCacheGeneration = async () => 'tip';
        db.getMaxBlockIndex = async () => 50;
        db.getMaxBlockTime = async () => 1000;
        connection.query.onFirstCall().rejects(new Error('unavailable'));
        connection.query.onSecondCall().callsFake(() => new Promise((resolve) => setTimeout(() => resolve([]), 11000)));
        const requests = Array.from({ length: 2 }, () => {
            const config = { coin: 'BTC', data: { method: 'getDispensers' } };
            return cachedPageRead(db, config, (reader) =>
                reader.doQuery(config, 'SELECT 1', [], null, { suppressErrorLog: true })).catch((error) => error);
        });
        await clock.tickAsync(11000);
        const [failed, retried] = await Promise.all(requests);
        expect(failed.name).to.equal('DbQueryError');
        expect(retried).to.deep.equal([]);
        expect(connection.query.firstCall.args[0]).to.deep.equal({ sql: 'SELECT 1', timeout: 10000 });
        expect(connection.query.secondCall.args[0]).to.equal('SELECT 1');
    });
});
