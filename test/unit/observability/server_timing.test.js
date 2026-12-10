'use strict';

const { expect } = require('chai');
const express = require('express');
const request = require('supertest');
const {
    applyServerTiming,
    instrumentPool,
    recordCacheLookup
} = require('../../../src/observability/request_timing.js');

function timingApp(){
    const connection = { query: async () => [] };
    const pool = instrumentPool({
        execute: async () => [],
        getConnection: async () => connection
    });
    const app = express();
    applyServerTiming(app, { EXPLORER_SERVER_TIMING: '1' });
    app.get('/BTC/api/timed', async (req, res) => {
        const pinned = await pool.getConnection();
        await Promise.all([pinned.query('SELECT pinned'), pool.execute('SELECT direct')]);
        recordCacheLookup(false);
        res.status(200).send('ok');
    });
    return app;
}

describe('server timing response headers', function () {
    it('reports database, application and cache cost before headers flush', async function () {
        const response = await request(timingApp()).get('/BTC/api/timed');
        expect(response.status).to.equal(200);
        expect(response.headers['x-query-count']).to.equal('2');
        expect(response.headers['server-timing']).to.match(
            /^db;dur=\d+\.\d{2};desc="2 queries", app;dur=\d+\.\d{2}, cache;desc="miss"$/
        );
    });

    it('stamps a response that performs no database or cache work', async function () {
        const app = express();
        applyServerTiming(app, { EXPLORER_SERVER_TIMING: '1' });
        app.get('/BTC/api/empty', (req, res) => res.sendStatus(204));
        const response = await request(app).get('/BTC/api/empty');
        expect(response.headers['x-query-count']).to.equal('0');
        expect(response.headers['server-timing']).to.match(
            /^db;dur=0\.00;desc="0 queries", app;dur=\d+\.\d{2}$/
        );
    });

    it('does not expose diagnostics when the flag and DEBUG are unset', async function () {
        const app = express();
        applyServerTiming(app, {});
        app.get('/BTC/api/empty', (req, res) => res.send('ok'));
        const response = await request(app).get('/BTC/api/empty');
        expect(response.headers).to.not.have.property('x-query-count');
        expect(response.headers).to.not.have.property('server-timing');
    });

    it('enables diagnostics when DEBUG is set', async function () {
        const app = express();
        applyServerTiming(app, { DEBUG: '1' });
        app.get('/BTC/api/empty', (req, res) => res.send('ok'));
        const response = await request(app).get('/BTC/api/empty');
        expect(response.headers['x-query-count']).to.equal('0');
        expect(response.headers['server-timing']).to.match(/^db;dur=0\.00/);
    });
});
