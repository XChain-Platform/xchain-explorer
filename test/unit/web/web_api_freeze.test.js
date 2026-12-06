// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const ENDPOINTS_PATH = path.join(ROOT, 'web', 'src', 'api', 'endpoints.json');
const LOCK_PATH = path.join(ROOT, 'web', 'openapi.lock.json');
const OPENAPI_PATH = path.join(ROOT, 'docs', 'openapi.json');
const SOURCE_DIR = path.join(ROOT, 'web', 'src');
const FORBIDDEN = ['/api/', '/icon/', '/relay'];

let api;
let endpoints;
let lock;
let openapi;
let sources;

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function templatesFrom(endpoints) {
    const { exceptions, ...templates } = endpoints;
    assert.ok(exceptions && typeof exceptions === 'object', 'endpoints exceptions must be named');
    return templates;
}

function sourceFiles(directory) {
    const files = [];
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...sourceFiles(file));
        } else if (entry.isFile() && file !== ENDPOINTS_PATH) {
            files.push(file);
        }
    }
    return files.sort();
}

function quotedLiterals(source) {
    const patterns = [/'(?:\\.|[^'\\])*'/g, /"(?:\\.|[^"\\])*"/g, /`(?:\\.|[^`\\])*`/g];
    return patterns.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => ({
        index: match.index,
        literal: match[0]
    })));
}

function isModuleSpecifier(source, index) {
    const prefix = source.slice(Math.max(0, index - 80), index);
    // import( covers lazy route chunks, whose paths name page folders such as pages/api.
    return /(?:\bfrom|\bimport\(?|\brequire\()\s*$/.test(prefix);
}

function forbiddenLiterals(files) {
    const problems = [];
    for (const [name, source] of Object.entries(files)) {
        for (const { index, literal } of quotedLiterals(source)) {
            const value = literal.slice(1, -1);
            if (isModuleSpecifier(source, index)) {
                continue;
            }
            for (const marker of FORBIDDEN) {
                if (value.includes(marker)) {
                    problems.push(`${name}: ${marker}`);
                }
            }
        }
    }
    return problems.sort();
}

function shippedSources() {
    return Object.fromEntries(sourceFiles(SOURCE_DIR).map((file) => [
        path.relative(ROOT, file),
        fs.readFileSync(file, 'utf8')
    ]));
}

function assertTemplatesLocked(endpoints, openapi, lock, api) {
    const templates = templatesFrom(endpoints);
    const rebuilt = api.buildLock(templates, openapi);
    assert.deepStrictEqual(lock.templates, rebuilt.templates, 'locked template matches have drifted');
}

function assertNoApiLiterals(files) {
    assert.deepStrictEqual(
        forbiddenLiterals(files),
        [],
        'web/src contains an API path outside endpoints.json'
    );
}

function assertUsedHashes(endpoints, openapi, lock, api) {
    const problems = api.lockProblems(lock, templatesFrom(endpoints), openapi)
        .filter((problem) => /^lock path .* (?:absent|changed) /.test(problem));
    assert.deepStrictEqual(problems, [], problems.join('\n'));
}

function assertPathSet(endpoints, openapi, lock, api) {
    const rebuilt = api.buildLock(templatesFrom(endpoints), openapi);
    assert.deepStrictEqual(
        Object.keys(lock.paths).sort(),
        Object.keys(rebuilt.paths).sort(),
        'lock path list differs from matched endpoint paths'
    );
}

async function loadFixtures() {
    api = await import('../../../web/tools/lock-openapi.mjs');
    endpoints = readJson(ENDPOINTS_PATH);
    lock = readJson(LOCK_PATH);
    openapi = readJson(OPENAPI_PATH);
    sources = shippedSources();
}

function registerPassingCases() {
    it('records the OpenAPI path matched by every endpoint template', function () {
        assertTemplatesLocked(endpoints, openapi, lock, api);
    });

    it('keeps API path literals out of web/src except endpoints.json', function () {
        assertNoApiLiterals(sources);
    });

    it('locks the canonical hash of every used OpenAPI path', function () {
        assertUsedHashes(endpoints, openapi, lock, api);
    });

    it('locks exactly the set of paths matched by endpoint templates', function () {
        assertPathSet(endpoints, openapi, lock, api);
    });

    it('stays green when an unused OpenAPI path changes', function () {
        const changed = clone(openapi);
        changed.paths['/{COIN}/api/mempool/{QUERY}/{TYPE}'].get.summary = 'Changed unused summary';
        assertTemplatesLocked(endpoints, changed, lock, api);
        assertNoApiLiterals(sources);
        assertUsedHashes(endpoints, changed, lock, api);
        assertPathSet(endpoints, changed, lock, api);
    });
}

function registerFailingCases() {
    it('fails template coverage for a fixture template absent from OpenAPI', function () {
        const broken = { ...endpoints, fixtureMissing: '/{COIN}/api/not-documented' };
        assert.throws(
            () => assertTemplatesLocked(broken, openapi, lock, api),
            /fixtureMissing.*matches no openapi path/
        );
    });

    it('fails the source scan for a stray API literal', function () {
        assert.throws(
            () => assertNoApiLiterals({ 'fixture.js': "const path = '/api/not-allowed';" }),
            /outside endpoints\.json/
        );
    });

    it('fails hash coverage when a used OpenAPI path changes', function () {
        const broken = clone(openapi);
        broken.paths['/{COIN}/api/network'].get.summary = 'Changed used summary';
        assert.throws(
            () => assertUsedHashes(endpoints, broken, lock, api),
            /lock path.*network.*changed/
        );
    });

    it('fails exact path coverage when a matched path is missing from the lock', function () {
        const broken = clone(lock);
        delete broken.paths['/{COIN}/api/network'];
        assert.throws(() => assertPathSet(endpoints, openapi, broken, api), /lock path list differs/);
    });
}

describe('web API freeze guard', function () {
    before(loadFixtures);
    registerPassingCases();
    registerFailingCases();
});
