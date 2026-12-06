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
 * Full-ingress performance helper: boots the production app factory against a
 * test MariaDB and provides load generation utilities.
 *
 * Requires: MariaDB on port 3307 (see docker-compose.test.yml)
 */

'use strict';

const autocannon  = require('autocannon');
const http        = require('http');
const { createTestConfigInfo } = require('../../integration/helpers/app-setup');
const { createApp: createApiApp } = require('../../../src/api.js');

const DB_PORT = 3307;

let server      = null;
let serverUrl   = null;
let cachedSetup = null;

// Boot an Express app with the explorer attached, bound to a random port
async function bootServer() {
    if (cachedSetup) return cachedSetup;

    // The perf fixture config declares only indexer + decoder DBs (no checkpoint
    // schema), so db/index.js's mandatory co-located hub-mirror invariant would
    // fatal at explorer.init(). None of the perf endpoints touch the hub-mirrored
    // tables (they are pure indexer-DB reads), so take the sanctioned bypass: start
    // anyway and let any hub-mirrored endpoint fail loud per request instead.
    process.env.ALLOW_NO_COLOCATED_HUB_DB = '1';

    // The perf fixture's seeded blocks carry fixed past timestamps, so the
    // tip-age freshness gate would answer 503 COIN_DATA_STALE on every route
    // being measured. Disable it via its own regtest escape hatch (explicit 0);
    // freshness behavior has its own unit coverage.
    process.env.EXPLORER_TIP_MAX_AGE_S = '0';

    // Raise the single-IP ceiling while retaining the production limiter's cost.
    // The suites reject non-2xx responses, so a refusal cannot inflate throughput.
    process.env.EXPLORER_RATE_LIMIT_RPM = '10000000';

    const configInfo = createTestConfigInfo(DB_PORT);
    const { app, explorer } = createApiApp({ configInfo, hubEndpoints: null });
    await explorer.init();

    await new Promise((resolve, reject) => {
        server = http.createServer(app);
        server.listen(0, '127.0.0.1', (err) => {
            if (err) return reject(err);
            const { port } = server.address();
            serverUrl = `http://127.0.0.1:${port}`;
            resolve();
        });
    });

    cachedSetup = { app, explorer, configInfo, serverUrl };
    return cachedSetup;
}

// Shut down the HTTP server
async function stopServer() {
    if (server) {
        await new Promise(resolve => server.close(resolve));
        server      = null;
        serverUrl   = null;
        cachedSetup = null;
    }
}

// Thin wrapper around autocannon's programmatic API (callback → Promise)
function runAutocannon(opts) {
    return new Promise((resolve, reject) => {
        const instance = autocannon(opts, (err, result) => {
            if (err) return reject(err);
            resolve(result);
        });
        autocannon.track(instance, { renderProgressBar: false });
    });
}

function getServerUrl() {
    return serverUrl;
}

module.exports = { bootServer, stopServer, runAutocannon, getServerUrl };
