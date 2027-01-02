/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md.
 *
 **********************************************************************
 * The POST route of the pre-flight: which request the global body parser
 * leaves alone, and that the route and its own parser are registered.
 */

'use strict';

const { expect } = require('chai');
const { srcText } = require('../../../helpers/source_text');
const XChainExplorer = require('../../../../src/XChainExplorer.js');

// api.js applies a deliberately tight 10kb json() to the whole app. That parser would
// 413 a legal 250-command BATCH before the route's own parser ever ran, so exactly one
// request is routed around it. The predicate is exported from the module that owns the
// route so the two cannot drift; these pin what it does and does not exempt.
describe('isPreflightPostRequest', function () {
    const yes = (method, path) => XChainExplorer.isPreflightPostRequest({ method, path });

    it('exempts POST /{coin}/api/preflight', function () {
        expect(yes('POST', '/RBTC/api/preflight')).to.equal(true);
        expect(yes('post', '/BTC/api/preflight')).to.equal(true);
        expect(yes('POST', '/RBTC/api/preflight/')).to.equal(true);
    });

    it('exempts nothing else: not the GET, not another route, not a prefix match', function () {
        expect(yes('GET', '/RBTC/api/preflight')).to.equal(false);
        expect(yes('POST', '/RBTC/api/feequote')).to.equal(false);
        expect(yes('POST', '/RBTC/api/contract/1/call')).to.equal(false);
        expect(yes('POST', '/RBTC/api/preflightish')).to.equal(false);
        expect(yes('POST', '/a/RBTC/api/preflight')).to.equal(false);
        expect(yes('POST', '/RBTC/api/preflight/extra')).to.equal(false);
    });

    it('is total over malformed input (it runs on every request)', function () {
        expect(XChainExplorer.isPreflightPostRequest(null)).to.equal(false);
        expect(XChainExplorer.isPreflightPostRequest({})).to.equal(false);
        expect(XChainExplorer.isPreflightPostRequest({ method: 'POST' })).to.equal(false);
    });
});

// Source-level pins, in the idiom of test/unit/openapi-coverage.test.js: the wiring
// above is only reachable if the route is actually registered and api.js actually
// skips the global parser for it.
describe('preflight POST wiring', function () {
    const fs = require('fs');
    const path = require('path');
    const SRC = srcText('src/XChainExplorer.js');
    const API = srcText('src/api.js');

    it('registers the POST route with its own body parser', function () {
        expect(SRC).to.match(/app\.post\('\/:coin\/api\/preflight'/);
        expect(SRC).to.match(/express\.json\(\{\s*limit:\s*PREFLIGHT_BODY_LIMIT\s*\}\)/);
    });

    it('routes the global 10kb parser around that one request', function () {
        expect(API).to.match(/isPreflightPostRequest\(req\)/);
        expect(API).to.match(/express\.json\(\{\s*limit:\s*'10kb'\s*\}\)/);
    });
});
