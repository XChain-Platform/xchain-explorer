// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test, vi } from 'vitest';

import {
    compareStatuses,
    run,
    snapshotStatuses
} from '../../tools/reloadGuard.mjs';

describe('compareStatuses', () => {
    test('accepts equal status maps', () => {
        expect(compareStatuses(
            { 'https://first.invalid/': 200 },
            { 'https://first.invalid/': 200 }
        )).toEqual({ ok: true, changed: [] });
    });

    test('reports a status that changed', () => {
        const url = 'https://first.invalid/';

        expect(compareStatuses({ [url]: 200 }, { [url]: 502 })).toEqual({
            ok: false,
            changed: [{ url, before: 200, after: 502 }]
        });
    });

    test('reports a URL present only in the after map', () => {
        const url = 'https://second.invalid/';

        expect(compareStatuses({}, { [url]: 200 })).toEqual({
            ok: false,
            changed: [{ url, before: null, after: 200 }]
        });
    });
});

describe('snapshotStatuses', () => {
    test('records numeric statuses and request errors in order', async () => {
        const urls = ['https://first.invalid/', 'https://second.invalid/'];
        const fetch = vi.fn()
            .mockResolvedValueOnce({ status: 200 })
            .mockRejectedValueOnce(new Error('unavailable'));

        await expect(snapshotStatuses(urls, { fetch })).resolves.toEqual({
            [urls[0]]: 200,
            [urls[1]]: 'error'
        });
        expect(fetch.mock.calls).toEqual([
            [urls[0], { method: 'GET', redirect: 'manual' }],
            [urls[1], { method: 'GET', redirect: 'manual' }]
        ]);
    });
});

describe('run', () => {
    test('writes and prints a snapshot', async () => {
        const directory = mkdtempSync(join(tmpdir(), 'reload-guard-'));
        const outputPath = join(directory, 'snapshot.json');
        const urls = ['https://first.invalid/', 'https://second.invalid/'];
        const fetch = vi.fn()
            .mockResolvedValueOnce({ status: 200 })
            .mockRejectedValueOnce(new Error('unavailable'));
        const output = [];

        await expect(run(['snapshot', outputPath, ...urls], {
            fetch,
            write: (text) => output.push(text)
        })).resolves.toBe(0);
        expect(JSON.parse(readFileSync(outputPath, 'utf8'))).toEqual({
            statuses: {
                [urls[0]]: 200,
                [urls[1]]: 'error'
            }
        });
        expect(output).toEqual([
            `RELOAD GUARD SNAPSHOT ${urls[0]} 200\n`,
            `RELOAD GUARD SNAPSHOT ${urls[1]} error\n`
        ]);
    });

    test('prints usage for a snapshot with no URL', async () => {
        const output = [];

        await expect(run(['snapshot', 'snapshot.json'], {
            fetch: vi.fn(),
            write: (text) => output.push(text)
        })).resolves.toBe(2);
        expect(output).toHaveLength(1);
        expect(output[0]).toMatch(/^Usage:/);
    });
});

describe('reloadGuard entry point', () => {
    const script = resolve('web/tools/reloadGuard.mjs');

    test('exits zero for equal files and one for a changed status', () => {
        const directory = mkdtempSync(join(tmpdir(), 'reload-guard-entry-'));
        const beforePath = join(directory, 'before.json');
        const afterPath = join(directory, 'after.json');
        const firstUrl = 'https://first.invalid/';
        const secondUrl = 'https://second.invalid/';
        writeFileSync(beforePath, JSON.stringify({
            statuses: { [firstUrl]: 200, [secondUrl]: 204 }
        }));
        writeFileSync(afterPath, JSON.stringify({
            statuses: { [firstUrl]: 200, [secondUrl]: 204 }
        }));

        const equal = spawnSync(process.execPath, [
            script,
            'compare',
            beforePath,
            afterPath
        ], { encoding: 'utf8' });

        expect(equal.status).toBe(0);
        expect(equal.stdout.trim()).toBe('RELOAD GUARD OK');

        writeFileSync(afterPath, JSON.stringify({
            statuses: { [firstUrl]: 503, [secondUrl]: 204 }
        }));
        const changed = spawnSync(process.execPath, [
            script,
            'compare',
            beforePath,
            afterPath
        ], { encoding: 'utf8' });

        expect(changed.status).toBe(1);
        expect(changed.stdout.trim()).toBe(
            `RELOAD GUARD CHANGED ${firstUrl}: 200 -> 503`
        );
    });
});
