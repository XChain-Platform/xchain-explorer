// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Reads the link preview tags of the page a real build writes.
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const TITLE = 'XChain Explorer';
const DESCRIPTION = 'Explore tokens, actions, addresses and blocks on Bitcoin, Litecoin and Dogecoin.';
const IMAGE = 'https://xchain.io/og/site/explorer.jpg';

let outDir;
let head;

beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), 'explorer-share-'));
    await promisify(execFile)(process.execPath, ['web/tools/run.mjs', 'build', '--outDir', outDir], {
        cwd: process.cwd(),
        env: { ...process.env, NODE_ENV: 'production' },
        maxBuffer: 16 * 1024 * 1024,
    });
    head = new JSDOM(await readFile(join(outDir, 'index.html'), 'utf8')).window.document.head;
}, 300_000);

afterAll(async () => {
    if (outDir) await rm(outDir, { recursive: true, force: true });
});

const contents = (name) => [...head.querySelectorAll(`meta[property="${name}"], meta[name="${name}"]`)]
    .map((tag) => tag.getAttribute('content'));

describe('the link preview of the built page', () => {
    it.each([
        ['description', DESCRIPTION],
        ['og:type', 'website'],
        ['og:site_name', 'XChain'],
        ['og:locale', 'en_US'],
        ['og:title', TITLE],
        ['og:description', DESCRIPTION],
        ['og:image', IMAGE],
        ['og:image:type', 'image/jpeg'],
        ['og:image:width', '1200'],
        ['og:image:height', '630'],
        ['og:image:alt', TITLE],
        ['twitter:card', 'summary_large_image'],
        ['twitter:site', '@xchain_io'],
        ['twitter:title', TITLE],
        ['twitter:description', DESCRIPTION],
        ['twitter:image', IMAGE],
        ['twitter:image:alt', TITLE],
    ])('says %s once', (name, value) => {
        expect(contents(name)).toEqual([value]);
    });

    it('keeps its title', () => {
        expect(head.querySelector('title').textContent).toBe(TITLE);
    });

    it('names no page address, because every page gets this file', () => {
        expect(contents('og:url')).toEqual([]);
        expect(head.querySelector('link[rel="canonical"]')).toBeNull();
    });
});
