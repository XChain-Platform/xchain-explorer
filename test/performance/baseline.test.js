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
 * Full-ingress performance baseline: includes the production HTTP chain.
 * Measures single-request latency for all endpoint categories.
 *
 * Measures handler + MariaDB round-trip time for individual requests.
 * Requires: MariaDB on port 3307 (docker compose -f test/integration/fixtures/docker-compose.test.yml up -d)
 */

'use strict';

const { expect }  = require('chai');
const http        = require('http');
const db          = require('../integration/helpers/db-setup');
const { bootServer, stopServer, getServerUrl } = require('./helpers/perf-setup');

const LATENCY_THRESHOLD_MS = 500;

const ENDPOINTS = [
    { name: 'token list',          path: '/RBTC/explorer/tokens' },
    { name: 'token detail',        path: '/RBTC/api/token/XCHAIN' },
    { name: 'sends by block',      path: '/RBTC/api/sends/50/block' },
    { name: 'address balances',    path: '/RBTC/api/balances/bcrt1qqyqszqgpqyqszqgpqyqszqgpqyqszqgpvxat9t' },
    { name: 'block detail',        path: '/RBTC/api/block/50' },
    { name: 'blocks list',         path: '/RBTC/explorer/blocks' },
    { name: 'broadcasts',          path: '/RBTC/explorer/broadcasts' },
    { name: 'issues list',         path: '/RBTC/explorer/issues' },
    { name: 'orders list',         path: '/RBTC/explorer/orders' },
    { name: 'history (address)',   path: '/RBTC/api/history/bcrt1qqyqszqgpqyqszqgpqyqszqgpqyqszqgpvxat9t/address' },
    { name: 'network status',      path: '/RBTC/api/network' },
];

// Simple HTTP GET that returns { status, elapsed }
function timedGet(url) {
    return new Promise((resolve) => {
        const start = Date.now();
        http.get(url, (res) => {
            let body = '';
            res.on('data', chunk => { body += chunk; });
            res.on('end', () => resolve({ status: res.statusCode, elapsed: Date.now() - start, body }));
        }).on('error', () => resolve({ status: 0, elapsed: Date.now() - start, body: '' }));
    });
}

function expectSuccessfulResponse(result, url) {
    expect(result.status, `Expected HTTP 200 from ${url}, got ${result.status}`).to.equal(200);
}

function registerEndpointLatencyTests() {
    for (const endpoint of ENDPOINTS) {
        it(`${endpoint.name} (${endpoint.path}) responds in < ${LATENCY_THRESHOLD_MS}ms`, async function () {
            this.timeout(10000);
            const url = getServerUrl() + endpoint.path;

            // Warm-up request (JIT, connection pool init)
            const warmup = await timedGet(url);
            expectSuccessfulResponse(warmup, url);

            // Measure over 5 iterations, take the median
            const times = [];
            for (let i = 0; i < 5; i++) {
                const result = await timedGet(url);
                expectSuccessfulResponse(result, url);
                times.push(result.elapsed);
            }
            times.sort((a, b) => a - b);
            const median = times[Math.floor(times.length / 2)];

            expect(median).to.be.below(LATENCY_THRESHOLD_MS,
                `Median latency ${median}ms exceeds ${LATENCY_THRESHOLD_MS}ms threshold (samples: ${times.join(', ')})`);
        });
    }
}

function registerAdditionalLatencyTests() {
    it('paginated API request (page=2) responds in < ' + LATENCY_THRESHOLD_MS + 'ms', async function () {
        this.timeout(10000);
        const url = getServerUrl() + '/RBTC/api/sends/50/block?page=2&limit=10';

        const warmup = await timedGet(url);
        expectSuccessfulResponse(warmup, url);
        const result = await timedGet(url);
        expectSuccessfulResponse(result, url);

        expect(result.elapsed).to.be.below(LATENCY_THRESHOLD_MS,
            `Page 2 latency ${result.elapsed}ms exceeds threshold`);
    });

    it('multiple sequential requests show consistent latency (no degradation)', async function () {
        this.timeout(30000);
        const url = getServerUrl() + '/RBTC/explorer/tokens';
        const times = [];

        for (let i = 0; i < 20; i++) {
            const result = await timedGet(url);
            expectSuccessfulResponse(result, url);
            times.push(result.elapsed);
        }

        // Compare first 5 vs last 5; last 5 should not be > 2x the first 5
        const firstAvg = times.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
        const lastAvg  = times.slice(-5).reduce((a, b) => a + b, 0) / 5;

        expect(lastAvg).to.be.below(firstAvg * 2 + 50,
            `Latency degraded: first 5 avg=${firstAvg.toFixed(0)}ms, last 5 avg=${lastAvg.toFixed(0)}ms`);
    });
}

describe('Performance baseline: single-request latency', function () {

    before(async function () {
        this.timeout(60000);
        await db.setupDatabase('../performance/helpers/seed-performance.sql');
        await bootServer();
    });

    after(async function () {
        this.timeout(10000);
        await stopServer();
        await db.closePool();
    });

    registerEndpointLatencyTests();
    registerAdditionalLatencyTests();

});
