// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    checkFixtures,
    fixtureFile,
    recordFixtures,
} from '../../tools/fixtureStore.mjs';

const temporaryDirectories = [];
const fetchedAt = new Date('2026-01-02T03:04:05.000Z');

function temporaryDirectory() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-fixture-store-'));
    temporaryDirectories.push(dir);
    return dir;
}

function response(status, body, headers = {}) {
    return {
        status,
        headers: {
            get(name) {
                return headers[name.toLowerCase()] ?? null;
            },
        },
        async text() {
            return body;
        },
    };
}

async function readJson(file) {
    return JSON.parse(await fs.promises.readFile(file, 'utf8'));
}

afterEach(() => {
    for (const dir of temporaryDirectories.splice(0)) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

describe('recordFixtures', () => {
    it('records paths serially and writes a sorted manifest', async () => {
        const dir = temporaryDirectory();
        const paths = ['/z?limit=1', '/a', '/m'];
        const answers = new Map(paths.map((requestPath) => {
            const url = `https://example.test${requestPath}`;
            return [url, response(200, JSON.stringify({ url }))];
        }));
        let inFlight = 0;
        let maximumInFlight = 0;
        const fetch = vi.fn(async (url) => {
            inFlight += 1;
            maximumInFlight = Math.max(maximumInFlight, inFlight);
            await Promise.resolve();
            inFlight -= 1;
            return answers.get(url);
        });

        const files = await recordFixtures({
            base: 'https://example.test/',
            paths,
            dir,
            fetch,
            sleep: vi.fn(),
            now: () => fetchedAt,
        });

        expect(maximumInFlight).toBe(1);
        expect(fetch).toHaveBeenCalledTimes(3);
        expect(fs.readdirSync(dir).filter((file) => file !== 'manifest.json')).toHaveLength(3);
        expect(files.map(({ url }) => url)).toEqual(['/a', '/m', '/z?limit=1']);
        expect(await readJson(path.join(dir, 'manifest.json'))).toEqual({ files });
        expect(fetch.mock.calls.map(([url]) => url)).toEqual([
            'https://example.test/z?limit=1',
            'https://example.test/a',
            'https://example.test/m',
        ]);
    });

    it('stores a 404 response with its parsed body', async () => {
        const dir = temporaryDirectory();
        const requestPath = '/missing';

        await recordFixtures({
            base: 'https://example.test',
            paths: [requestPath],
            dir,
            fetch: vi.fn(async () => response(404, '{"error":"not found"}')),
            sleep: vi.fn(),
            now: () => fetchedAt,
        });

        expect(await readJson(path.join(dir, fixtureFile(requestPath)))).toEqual({
            url: requestPath,
            status: 404,
            body: { error: 'not found' },
            fetchedAt: fetchedAt.toISOString(),
        });
    });

    it('stores a non-JSON body as text', async () => {
        const dir = temporaryDirectory();
        const requestPath = '/plain';

        await recordFixtures({
            base: 'https://example.test',
            paths: [requestPath],
            dir,
            fetch: vi.fn(async () => response(400, 'plain response')),
            sleep: vi.fn(),
            now: () => fetchedAt,
        });

        const fixture = await readJson(path.join(dir, fixtureFile(requestPath)));
        expect(fixture.body).toBe('plain response');
        expect(fixture.status).toBe(400);
    });

    it('honors Retry-After before retrying a 429', async () => {
        const dir = temporaryDirectory();
        const sleep = vi.fn(async () => {});
        const fetch = vi
            .fn()
            .mockResolvedValueOnce(response(429, '{}', { 'retry-after': '3' }))
            .mockResolvedValueOnce(response(200, '{"ok":true}'));

        const files = await recordFixtures({
            base: 'https://example.test',
            paths: ['/limited'],
            dir,
            fetch,
            sleep,
            now: () => fetchedAt,
        });

        expect(fetch).toHaveBeenCalledTimes(2);
        expect(sleep).toHaveBeenCalledTimes(1);
        expect(sleep).toHaveBeenCalledWith(3000);
        expect(files[0].status).toBe(200);
    });

    it('throws an error naming the path after five retries', async () => {
        const dir = temporaryDirectory();
        const fetch = vi.fn(async () => response(429, '{}'));
        const sleep = vi.fn(async () => {});

        await expect(recordFixtures({
            base: 'https://example.test',
            paths: ['/always-limited'],
            dir,
            fetch,
            sleep,
            now: () => fetchedAt,
        })).rejects.toThrow('/always-limited');
        expect(fetch).toHaveBeenCalledTimes(6);
        expect(sleep).toHaveBeenCalledTimes(5);
        expect(sleep).toHaveBeenCalledWith(1000);
    });

    it('names a path when the network fails', async () => {
        const dir = temporaryDirectory();

        await expect(recordFixtures({
            base: 'https://example.test',
            paths: ['/network-failure'],
            dir,
            fetch: vi.fn(async () => { throw new Error('offline'); }),
            sleep: vi.fn(),
            now: () => fetchedAt,
        })).rejects.toThrow('/network-failure');
    });
});

describe('fixtureFile', () => {
    it('is stable and distinguishes query strings', () => {
        const first = '/TBTC/api/token/XCHAIN?limit=1';
        const second = '/TBTC/api/token/XCHAIN?limit=2';

        expect(fixtureFile(first)).toBe(fixtureFile(first));
        expect(fixtureFile(first)).not.toBe(fixtureFile(second));
    });

    it('distinguishes paths whose first 80 normalized characters match', () => {
        const prefix = `/${'a'.repeat(90)}`;
        expect(fixtureFile(`${prefix}x`)).not.toBe(fixtureFile(`${prefix}y`));
    });
});

describe('checkFixtures', () => {
    it('reports a complete recorded set', async () => {
        const dir = temporaryDirectory();
        const paths = ['/one', '/two'];

        await recordFixtures({
            base: 'https://example.test',
            paths,
            dir,
            fetch: vi.fn(async () => response(200, '{}')),
            sleep: vi.fn(),
            now: () => fetchedAt,
        });

        expect(checkFixtures({ paths, dir })).toEqual({
            ok: true,
            missing: [],
            unlisted: [],
        });
    });

    it('reports a path whose fixture file was removed', async () => {
        const dir = temporaryDirectory();
        const paths = ['/one', '/two'];

        await recordFixtures({
            base: 'https://example.test',
            paths,
            dir,
            fetch: vi.fn(async () => response(200, '{}')),
            sleep: vi.fn(),
            now: () => fetchedAt,
        });
        fs.rmSync(path.join(dir, fixtureFile('/two')));

        expect(checkFixtures({ paths, dir })).toEqual({
            ok: false,
            missing: ['/two'],
            unlisted: [],
        });
    });

    it('reports an unlisted manifest entry without failing', async () => {
        const dir = temporaryDirectory();
        const recordedPaths = ['/one', '/extra'];

        await recordFixtures({
            base: 'https://example.test',
            paths: recordedPaths,
            dir,
            fetch: vi.fn(async () => response(200, '{}')),
            sleep: vi.fn(),
            now: () => fetchedAt,
        });

        expect(checkFixtures({ paths: ['/one'], dir })).toEqual({
            ok: true,
            missing: [],
            unlisted: ['/extra'],
        });
    });
});
