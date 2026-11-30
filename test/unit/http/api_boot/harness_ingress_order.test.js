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

// The chaos harnesses boot through createApp so their load reaches production's
// ingress guards in production order. This pins that delegation and the factory
// order without loading either harness or its external services.

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');

const TEST_ROOT = path.resolve(__dirname, '..', '..', '..');
const HARNESSES = [
    'chaos/helpers/chaos-setup.js',
    'chaos/api_overload.test.js'
];
const PERF_HARNESS = 'performance/helpers/perf-setup.js';
const API_SOURCE = fs.readFileSync(path.resolve(TEST_ROOT, '..', 'src', 'api.js'), 'utf8');
const CREATE_APP_SOURCE = API_SOURCE.slice(
    API_SOURCE.indexOf('function createApp(options = {})'),
    API_SOURCE.indexOf('async function startApi()')
);

describe('chaos harness ingress', function () {
    for(const relative of HARNESSES) {
        describe(relative, function () {
            const source = fs.readFileSync(path.join(TEST_ROOT, relative), 'utf8');
            it('mounts no bare express.json parser', function () {
                expect(source).to.not.match(/express\.json\(/);
            });

            it('boots through the production app factory', function () {
                expect(source).to.include('createApiApp({ configInfo, hubEndpoints: null })');
                expect(source).to.not.match(/new XChainExplorer\(/);
                expect(source).to.not.match(/applyJsonBody\(/);
                expect(source).to.not.match(/applyBodyErrorHandler\(/);
                expect(source).to.not.match(/rateLimit\(\{/);
            });
        });
    }
});

describe('production app ingress used by the chaos harnesses', function () {
    const at = needle => CREATE_APP_SOURCE.indexOf(needle);

    it('mounts CORS, the limiter, the body ceiling, the explorer, then the refusal handler', function () {
        const order = ['applyCors(app', 'applyRateLimits(app', 'applyJsonBody(app, XChainExplorer)',
            'new XChainExplorer(', 'applyBodyErrorHandler(app)'].map(at);
        expect(order.every(index => index >= 0), 'every step is present: ' + order.join(',')).to.equal(true);
        expect(order).to.deep.equal([...order].sort((a, b) => a - b));
    });

    it('mounts the limiter ahead of the body parser, so a throttled body is never read', function () {
        expect(at('applyRateLimits(app')).to.be.below(at('applyJsonBody(app, XChainExplorer)'));
    });
});

describe('performance harness ingress', function () {
    const source = fs.readFileSync(path.join(TEST_ROOT, PERF_HARNESS), 'utf8');

    it('boots through the production app factory', function () {
        expect(source).to.match(/require\('\.\.\/\.\.\/\.\.\/src\/api\.js'\)/);
        expect(source).to.match(/createApiApp\(\{ configInfo, hubEndpoints: null \}\)/);
        expect(source).to.not.match(/new XChainExplorer\(/);
    });

    it('mounts no bare JSON parser', function () {
        expect(source).to.not.match(/express\.json\(/);
    });
});
