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
 * Full-ingress pool exhaustion tests: includes the production HTTP chain.
 * Verifies behavior when concurrent requests exceed the DB pool limit.
 *
 * With connectionLimit=25, these tests fire 30+ simultaneous requests to verify
 * the server handles pool saturation gracefully without crashes or hangs.
 *
 * Requires: MariaDB on port 3307 (docker compose -f test/integration/fixtures/docker-compose.test.yml up -d)
 */

'use strict';

const { expect } = require('chai');
const http       = require('http');
const db         = require('../integration/helpers/db-setup');
const { bootServer, stopServer, getServerUrl } = require('./helpers/perf-setup');

// Simple HTTP GET returning a promise with { status, elapsed }
function httpGet(url) {
    return new Promise((resolve) => {
        const start = Date.now();
        const req = http.get(url, (res) => {
            let body = '';
            res.on('data', chunk => { body += chunk; });
            res.on('end', () => resolve({ status: res.statusCode, elapsed: Date.now() - start }));
        });
        req.on('error', () => resolve({ status: 0, elapsed: Date.now() - start }));
        req.setTimeout(15000, () => { req.destroy(); resolve({ status: 0, elapsed: Date.now() - start }); });
    });
}

function expectNoIngressRefusals(results) {
    const refusals = results.filter(result => result.status === 429).length;
    expect(refusals, `Expected no ingress refusals, got ${refusals}`).to.equal(0);
}

async function setUpPoolExhaustion() {
    this.timeout(60000);
    await db.setupDatabase('../performance/helpers/seed-performance.sql');
    await bootServer();
}

async function tearDownPoolExhaustion() {
    this.timeout(10000);
    await stopServer();
    await db.closePool();
}

async function testThirtyRequests() {
    this.timeout(30000);
    const url      = getServerUrl() + '/RBTC/explorer/tokens';
    const promises = Array.from({ length: 30 }, () => httpGet(url));
    const results  = await Promise.all(promises);
    expectNoIngressRefusals(results);

    const errors    = results.filter(r => r.status !== 200).length;
    const errorRate = errors / results.length;

    expect(errorRate).to.be.below(0.10,
        `${errors}/30 requests failed (${(errorRate * 100).toFixed(0)}%); expected < 10% error rate`);
}

async function testFiftyRequests() {
    this.timeout(30000);
    const url   = getServerUrl() + '/RBTC/api/sends/50/block';
    const start = Date.now();
    const promises = Array.from({ length: 50 }, () => httpGet(url));
    const results = await Promise.all(promises);
    expectNoIngressRefusals(results);
    const elapsed = Date.now() - start;

    expect(elapsed).to.be.below(20000,
        `Requests took ${elapsed}ms (possible pool deadlock)`);
}

async function testRecovery() {
    this.timeout(30000);
    const url = getServerUrl() + '/RBTC/explorer/tokens';

    // Burst: saturate the pool
    const burst = Array.from({ length: 40 }, () => httpGet(url));
    const burstResults = await Promise.all(burst);
    expectNoIngressRefusals(burstResults);

    // Recovery: single requests should be fast again
    const recovery = await httpGet(url);
    expect(recovery.elapsed).to.be.below(1000,
        `Post-saturation recovery took ${recovery.elapsed}ms; pool may not be releasing connections`);
    expect(recovery.status).to.equal(200);
}

async function testSharedPool() {
    this.timeout(30000);
    const base = getServerUrl();
    const endpoints = [
        '/RBTC/explorer/tokens',
        '/RBTC/api/sends/50/block',
        '/RBTC/explorer/blocks',
        '/RBTC/explorer/broadcasts',
        '/RBTC/explorer/issues',
    ];

    // 5 requests to each endpoint simultaneously (25 total)
    const promises = [];
    for (const ep of endpoints) {
        for (let i = 0; i < 5; i++) {
            promises.push(httpGet(base + ep));
        }
    }
    const results = await Promise.all(promises);
    expectNoIngressRefusals(results);

    const errors = results.filter(r => r.status !== 200).length;
    expect(errors).to.be.below(5,
        `${errors}/25 mixed-endpoint requests failed`);
}

describe('Pool exhaustion: concurrent requests beyond pool limit', function () {
    before(setUpPoolExhaustion);
    after(tearDownPoolExhaustion);
    it('handles 30 simultaneous requests with < 10% errors (pool limit = 25)', testThirtyRequests);
    it('handles 50 simultaneous requests without hanging (timeout < 20s)', testFiftyRequests);
    it('recovers to normal latency after pool saturation burst', testRecovery);
    it('concurrent requests to different endpoints share pool gracefully', testSharedPool);

});
