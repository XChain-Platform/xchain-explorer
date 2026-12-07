'use strict';

const { expect } = require('chai');
const {
    getRequestTiming,
    instrumentPool,
    runWithRequestTiming
} = require('../../../src/observability/request_timing.js');

function stubPool(){
    const connection = {
        query: async () => [],
        execute: async () => []
    };
    return instrumentPool({
        query: async () => [],
        execute: async () => [],
        getConnection: async () => connection
    });
}

async function nestedQuery(pool){
    await Promise.resolve();
    const connection = await pool.getConnection();
    await Promise.resolve().then(() => connection.query('SELECT nested'));
}

async function countedWork(pool, statements){
    return runWithRequestTiming(async () => {
        await Promise.all(Array.from({ length: statements }, (_, i) =>
            Promise.resolve().then(() => pool.query('SELECT ' + i))));
        return { ...getRequestTiming() };
    });
}

describe('request timing query counter', function () {
    it('keeps the request context across nested awaits', async function () {
        const pool = stubPool();
        const timing = await runWithRequestTiming(async () => {
            await nestedQuery(pool);
            return { ...getRequestTiming() };
        });
        expect(timing.queryCount).to.equal(1);
        expect(timing.dbDurationMs).to.be.at.least(0);
    });

    it('counts parallel query and execute calls in one request', async function () {
        const pool = stubPool();
        const timing = await runWithRequestTiming(async () => {
            await Promise.all([pool.query('SELECT one'), pool.execute('SELECT two')]);
            return { ...getRequestTiming() };
        });
        expect(timing.queryCount).to.equal(2);
    });

    it('counts a pool method and its delegated connection call once', async function () {
        const connection = { query: async () => [] };
        const pool = instrumentPool({
            getConnection: async () => connection,
            query: async function(sql){
                return (await this.getConnection()).query(sql);
            }
        });
        const timing = await runWithRequestTiming(async () => {
            await pool.query('SELECT delegated');
            return { ...getRequestTiming() };
        });
        expect(timing.queryCount).to.equal(1);
    });

    it('does not mix two concurrent request contexts', async function () {
        const pool = stubPool();
        const [two, three] = await Promise.all([
            countedWork(pool, 2),
            countedWork(pool, 3)
        ]);
        expect(two.queryCount).to.equal(2);
        expect(three.queryCount).to.equal(3);
    });
});
