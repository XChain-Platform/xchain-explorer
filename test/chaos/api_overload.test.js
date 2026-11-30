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

const http = require('http');
const fs   = require('fs');
const path = require('path');
const { expect } = require('chai');
const { createTestConfigInfo } = require('../integration/helpers/app-setup');
const { applyChaosBootEnv } = require('./helpers/chaos-setup');
const { createApp: createApiApp } = require('../../src/api.js');
const autocannon     = require('autocannon');

const {
    seedDatabase,
    httpGet,
    openSlowSocket,
    waitUntil,
    DB_PORT
} = require('./helpers/chaos-setup');
const {
    waitForToxiproxy,
    createProxy,
    resetProxy
} = require('./helpers/toxiproxy-client');

// ---------------------------------------------------------------------------
// Rate-limited server independent of the shared cache in chaos-setup
// ---------------------------------------------------------------------------

let rlServer    = null;
let rlServerUrl = null;

async function startRateLimitedServer(limit) {
    process.env.EXPLORER_RATE_LIMIT_RPM = String(limit);
    applyChaosBootEnv();
    const configInfo = createTestConfigInfo(DB_PORT);
    const { app, explorer } = createApiApp({ configInfo, hubEndpoints: null });
    await explorer.init();

    const server = http.createServer(app);
    const url = await new Promise((resolve, reject) => {
        server.listen(0, '127.0.0.1', (err) => {
            if (err) return reject(err);
            resolve(`http://127.0.0.1:${server.address().port}`);
        });
    });
    return { server, url };
}

async function bootRateLimitedServer() {
    if (rlServer) return rlServerUrl;
    ({ server: rlServer, url: rlServerUrl } = await startRateLimitedServer(500));
    return rlServerUrl;
}

async function stopRateLimitedServer() {
    if (rlServer) {
        await new Promise(resolve => rlServer.close(resolve));
        rlServer    = null;
        rlServerUrl = null;
    }
}

function runAutocannonHelper(opts) {
    return new Promise((resolve, reject) => {
        const instance = autocannon(opts, (err, result) => {
            if (err) return reject(err);
            resolve(result);
        });
        autocannon.track(instance, { renderProgressBar: false });
    });
}

function chaosJavaScriptFiles(dir) {
    const files = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...chaosJavaScriptFiles(entryPath));
        else if (entry.name.endsWith('.js')) files.push(entryPath);
    }
    return files;
}

describe('Chaos harness production boot guard', function () {
    it('does not build a local parser or rate limiter', function () {
        const forbidden = [
            ['express', '-rate-limit'].join(''),
            ['express', '.json('].join(''),
            ['applyJson', 'Body'].join(''),
            ['applyBody', 'ErrorHandler'].join(''),
            ['rate', 'Limit({'].join('')
        ];
        for (const file of chaosJavaScriptFiles(__dirname)) {
            const source = fs.readFileSync(file, 'utf8');
            for (const needle of forbidden) {
                expect(source, `${path.relative(__dirname, file)} contains ${needle}`)
                    .to.not.include(needle);
            }
        }

        const helperSource = fs.readFileSync(path.join(__dirname, 'helpers/chaos-setup.js'), 'utf8');
        const overloadSource = fs.readFileSync(__filename, 'utf8');
        expect(helperSource).to.include('createApiApp({ configInfo, hubEndpoints: null })');
        expect(helperSource).to.include("EXPLORER_RATE_LIMIT_RPM = '10000000'");
        expect(overloadSource).to.include('createApiApp({ configInfo, hubEndpoints: null })');
        expect(overloadSource).to.include('startRateLimitedServer(500)');
    });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function httpPost(urlPath, body, opts = {}) {
    const base = opts.baseUrl || rlServerUrl;
    return new Promise((resolve, reject) => {
        const url = new URL(urlPath, base);
        const payload = typeof body === 'string' ? body : JSON.stringify(body);
        const req = http.request(url.href, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
            },
            timeout: opts.timeout || 10000
        }, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
        req.write(payload);
        req.end();
    });
}

function httpGetLocal(urlPath, opts = {}) {
    const base = opts.baseUrl || rlServerUrl;
    return new Promise((resolve, reject) => {
        const url = new URL(urlPath, base);
        const req = http.get(url.href, { timeout: opts.timeout || 10000 }, (res) => {
            let body = '';
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => resolve({ statusCode: res.statusCode, headers: res.headers, body }));
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });
    });
}

// ---------------------------------------------------------------------------
// Suite setup / teardown
// ---------------------------------------------------------------------------

async function setUpApiOverload() {
    this.timeout(60000);
    await waitForToxiproxy();
    await createProxy();
    await seedDatabase();
    await bootRateLimitedServer();
}

async function tearDownApiOverload() {
    this.timeout(15000);
    await stopRateLimitedServer();
}

// ---------------------------------------------------------------------------
// CE-API-01: Single-IP Burst Traffic
// ---------------------------------------------------------------------------

function registerSingleIpBurstTests() {
describe('CE-API-01: Single-IP Burst Traffic', function () {
    this.timeout(30000);

    it('rate limiter should reject some requests while still serving others', async function () {
        const result = await runAutocannonHelper({
            url: `${rlServerUrl}/RBTC/explorer/blocks/all`,
            connections: 50,
            duration: 5,
            requests: [{ method: 'GET' }]
        });

        // Some requests must have been rate-limited (non-2xx responses exist)
        expect(result.non2xx, 'expected at least one non-2xx response from rate limiter')
            .to.be.above(0);

        // Server must still have served some requests successfully
        expect(result['2xx'], 'expected at least one successful response')
            .to.be.above(0);
    });
});
}

// ---------------------------------------------------------------------------
// CE-API-02: Sustained High Concurrency
// ---------------------------------------------------------------------------

function registerConcurrencyTests() {
describe('CE-API-02: Sustained High Concurrency', function () {
    this.timeout(60000);

    it('server should remain alive after sustained high-concurrency burst', async function () {
        const result = await runAutocannonHelper({
            url: `${rlServerUrl}/RBTC/explorer/blocks/all`,
            connections: 100,
            duration: 10,
            requests: [{ method: 'GET' }]
        });

        // Track errors and timeouts (informational)
        console.log(`CE-API-02: errors=${result.errors || 0}, timeouts=${result.timeouts || 0}`);

        // Server must not have crashed: a health-check request must succeed
        // Server is alive if it responds with any HTTP status (429 = rate limited, also valid)
        const health = await httpGetLocal('/RBTC/api/status');
        expect(
            health.statusCode,
            'server should still respond after sustained load'
        ).to.be.oneOf([200, 429]);

        // Total requests attempted must be non-zero
        const totalRequests = (result['2xx'] || 0) + (result.non2xx || 0) + (result.errors || 0);
        expect(totalRequests, 'autocannon should have sent at least one request').to.be.above(0);
    });
});
}

// ---------------------------------------------------------------------------
// CE-API-03: Slowloris (Slow Client Connections)
// ---------------------------------------------------------------------------

async function openHeldSlowSockets() {
    const serverUrl = new URL(rlServerUrl);
    const port = parseInt(serverUrl.port, 10);
    const host = serverUrl.hostname;

    // Collect the connections the server accepts, so the head-start below can
    // wait on the condition this test actually needs (the server is holding
    // the partial headers) instead of a fixed 1 s pause. The client handles
    // are no evidence: openSlowSocket resolves once the 33 header bytes are
    // handed to the kernel, so every client socket reads as "sent" while the
    // server has accepted only a couple of them.
    const PARTIAL_HEADER_BYTES = 33; // 'GET / HTTP/1.1\r\nHost: localhost\r\n'
    const accepted = [];
    const collectAccepted = (sock) => accepted.push(sock);
    rlServer.on('connection', collectAccepted);

    // Open 50 slow sockets that send partial HTTP headers
    const socketPromises = [];
    for (let i = 0; i < 50; i++) {
        socketPromises.push(openSlowSocket(port, host).catch(() => null));
    }
    const slowSockets = (await Promise.all(socketPromises)).filter(Boolean);

    // Wait until the server holds a half-open request for every slow socket.
    const heldHalfOpen = () =>
        accepted.filter(s => s.bytesRead >= PARTIAL_HEADER_BYTES).length;
    const allHeld = await waitUntil(() => heldHalfOpen() >= slowSockets.length,
        { timeout: 1000, interval: 20 });
    rlServer.removeListener('connection', collectAccepted);
    return { slowSockets, allHeld };
}

function registerSlowlorisTests() {
describe('CE-API-03: Slowloris (Slow Client Connections)', function () {
    this.timeout(60000);

    it('legitimate requests should succeed while slow sockets are held open', async function () {
        const { slowSockets, allHeld } = await openHeldSlowSockets();
        expect(allHeld, 'the server should hold a partial request for every slow socket')
            .to.equal(true);

        // Fire 10 legitimate HTTP GET requests while slow sockets are held open
        const legitimateRequests = [];
        for (let i = 0; i < 10; i++) {
            legitimateRequests.push(httpGetLocal('/RBTC/explorer/blocks/all', { timeout: 15000 }));
        }

        const responses = await Promise.allSettled(legitimateRequests);

        // Clean up slow sockets
        for (const sock of slowSockets) {
            try { sock.destroy(); } catch (_) { /* ignore */ }
        }

        // At least some legitimate requests must have completed successfully
        // Under rate limiting + slowloris, legitimate requests may get 200, 429, or timeout.
        // The key assertion: the server is still responsive (not frozen by slowloris).
        const completed = responses.filter(r => r.status === 'fulfilled');
        expect(completed.length, 'at least 5 of 10 legitimate requests should complete').to.be.at.least(5);

        // Verify server recovery by polling the real post-condition (the status
        // route answers again) instead of pausing a fixed 500ms and hoping the
        // destroyed sockets have been reaped by then.
        let serverAlive = false;
        await waitUntil(async () => {
            try {
                const recovery = await httpGetLocal('/RBTC/api/status');
                serverAlive = typeof recovery.statusCode === 'number';
            } catch { serverAlive = false; }
            return serverAlive;
        }, { timeout: 15000, interval: 250 });
        expect(serverAlive, 'server should be alive after slowloris cleanup').to.equal(true);
    });
});
}

// ---------------------------------------------------------------------------
// CE-API-04: Large Payload Rejection
// ---------------------------------------------------------------------------

function registerLargePayloadTests() {
describe('CE-API-04: Large Payload Rejection', function () {
    this.timeout(30000);

    // The burst tests above spend the shared server's per-minute budget, which
    // would turn every body here into a 429. These tests run on their own server
    // whose budget is exactly the four requests below, so the fifth is throttled.
    let payload = null;
    before(async function () {
        this.timeout(60000);
        payload = await startRateLimitedServer(4);
    });
    after(async function () {
        if (payload) await new Promise(resolve => payload.server.close(resolve));
    });

    it('5KB body should receive a response (within limit)', async function () {
        const body = 'x'.repeat(5 * 1024);
        const res = await httpPost('/RBTC/explorer/blocks/all', body, { baseUrl: payload.url });
        expect(res.statusCode, '5KB payload should not be rejected with 413')
            .to.not.equal(413);
        expect(res.statusCode, 'a body that is not JSON is refused as a bad request').to.equal(400);
        expect(JSON.parse(res.body).code).to.equal('INVALID_JSON_BODY');
    });

    it('20KB body should be rejected with 413 (exceeds 10KB limit)', async function () {
        const body = 'x'.repeat(20 * 1024);
        const res = await httpPost('/RBTC/explorer/blocks/all', body, { baseUrl: payload.url });
        expect(res.statusCode, '20KB payload should be rejected with 413 Payload Too Large')
            .to.equal(413);
        expect(JSON.parse(res.body).code).to.equal('BODY_TOO_LARGE');
    });

    it('20KB body on a JSON-RPC entry path should be refused with a JSON-RPC error', async function () {
        const res = await httpPost('/RBTC/api', 'x'.repeat(20 * 1024), { baseUrl: payload.url });
        expect(res.statusCode).to.equal(413);
        const answer = JSON.parse(res.body);
        expect(answer.jsonrpc).to.equal('2.0');
        expect(answer.error.code).to.equal(-32600);
    });

    it('server should handle subsequent requests normally after a 413 rejection', async function () {
        // We just verify the server is alive and responding (any HTTP status is fine).
        let serverAlive = false;
        try {
            const res = await httpGetLocal('/RBTC/api/status', { baseUrl: payload.url });
            serverAlive = typeof res.statusCode === 'number';
        } catch { serverAlive = false; }
        expect(serverAlive, 'server should still be responsive after 413 rejection').to.equal(true);
    });

    it('an over-budget caller should be answered 429 before its body is read', async function () {
        const res = await httpPost('/RBTC/explorer/blocks/all', 'x'.repeat(20 * 1024), { baseUrl: payload.url });
        expect(res.statusCode, 'the limiter runs ahead of the body parser, as in production').to.equal(429);
    });
});
}

describe('Chaos: API Overload', function () {
    before(setUpApiOverload);
    after(tearDownApiOverload);
    registerSingleIpBurstTests();
    registerConcurrencyTests();
    registerSlowlorisTests();
    registerLargePayloadTests();
});
