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
 ********************************************************************/

'use strict';

const assert = require('node:assert/strict');

const { buildBaseline } = require('../../../../tools/theme-parity/capture-baseline.js');
const probeSchema = require('../../../../tools/theme-parity/parity-probe.js');

function manifest() {
    const matched = 2;
    const keys = matched * probeSchema.properties.count + probeSchema.anchors.count - matched;
    const mode = (rendHash, rendered) => ({
        rule: { hash: '11111111', keys: 3 },
        rend: { hash: rendHash, keys },
        anchors: `${matched}/${probeSchema.anchors.count}`,
        cssRules: 4,
        rendered,
    });
    return {
        phase: 'before',
        probe: probeSchema,
        run: { id: 'capture-run', startedAt: 100, exportedAt: 200 },
        pages: {
            home: {
                url: '/RDOGE',
                probe: probeSchema,
                runId: 'capture-run',
                capturedAt: 150,
                sheets: {
                    '/css/xchain.css': 'aaaaaaaa',
                    '/themes/classic/tokens.css': 'bbbbbbbb',
                },
                light: mode('22222222', 'white | black'),
                dark: mode('33333333', 'black | white'),
                coverage: {
                    sheets: {
                        '/css/xchain.css': { selectors: ['body', '.card'], matched: ['body'] },
                    },
                },
            },
        },
    };
}

function build(capture) {
    return buildBaseline(capture, { date: '2026-12-06', venue: 'unit-test' });
}

describe('theme parity capture run window', function () {
    it('builds a baseline from a page captured inside its run window', function () {
        const baseline = build(manifest());
        assert.equal(baseline.pages.home.url, '/RDOGE');
        assert.deepEqual(baseline.sheets, {
            '/css/xchain.css': 'aaaaaaaa',
            '/themes/classic/tokens.css': 'bbbbbbbb',
        });
    });

    it('refuses a manifest with no run object and names the page', function () {
        const capture = manifest();
        delete capture.run;
        assert.throws(() => build(capture), /Page home capture manifest run must be an object/);
    });

    it('refuses a non-string run id and names the page', function () {
        const capture = manifest();
        capture.run.id = 42;
        assert.throws(() => build(capture), /Page home capture manifest run\.id must be a string/);
    });

    for (const field of ['startedAt', 'exportedAt']) {
        it(`refuses a non-numeric run ${field} and names the page`, function () {
            const capture = manifest();
            capture.run[field] = String(capture.run[field]);
            assert.throws(() => build(capture), new RegExp(`Page home capture manifest run\\.${field} must be a number`));
        });
    }

    it('refuses a run that starts after it is exported and names the page', function () {
        const capture = manifest();
        capture.run.startedAt = 201;
        assert.throws(() => build(capture),
            /Page home capture manifest run\.startedAt must not be after run\.exportedAt/);
    });

    it('refuses a page from a different run and names the page', function () {
        const capture = manifest();
        capture.pages.home.runId = 'another-run';
        assert.throws(() => build(capture), /Page home\.runId must match capture manifest run\.id/);
    });

    it('refuses a page with a non-numeric capture time and names the page', function () {
        const capture = manifest();
        capture.pages.home.capturedAt = '150';
        assert.throws(() => build(capture), /Page home\.capturedAt must be a number/);
    });

    for (const capturedAt of [99, 201]) {
        it(`refuses a page captured at ${capturedAt} outside the run window`, function () {
            const capture = manifest();
            capture.pages.home.capturedAt = capturedAt;
            assert.throws(() => build(capture),
                /Page home\.capturedAt must be within the capture manifest run window/);
        });
    }
});
