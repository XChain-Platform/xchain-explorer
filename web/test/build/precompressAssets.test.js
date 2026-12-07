// @vitest-environment node

// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { precompressAssetsPlugin } from '../../tools/precompressAssets.mjs';

describe('precompressAssetsPlugin', () => {
    it('writes gzip and Brotli siblings for large assets and skips small assets', async () => {
        const assetsDir = await mkdtemp(join(tmpdir(), 'xchain-precompress-'));
        const largePath = join(assetsDir, 'main-12345678.js');
        const smallPath = join(assetsDir, 'small-12345678.css');
        const original = Buffer.from('const value = "compress me";\n'.repeat(100));

        await Promise.all([
            writeFile(largePath, original),
            writeFile(smallPath, 'body {}\n'),
        ]);

        await precompressAssetsPlugin({ assetsDir }).closeBundle();

        const files = (await readdir(assetsDir)).sort();
        expect(files).toEqual([
            'main-12345678.js',
            'main-12345678.js.br',
            'main-12345678.js.gz',
            'small-12345678.css',
        ]);

        const [brotli, gzip] = await Promise.all([
            readFile(`${largePath}.br`),
            readFile(`${largePath}.gz`),
        ]);
        expect(brotliDecompressSync(brotli)).toEqual(original);
        expect(gunzipSync(gzip)).toEqual(original);
    });

    it('uses the resolved Vite output and assets directories', async () => {
        const root = await mkdtemp(join(tmpdir(), 'xchain-precompress-root-'));
        const outDir = await mkdtemp(join(tmpdir(), 'xchain-precompress-out-'));
        const assetsDir = join(outDir, 'static');
        await mkdir(assetsDir);

        const sourcePath = join(assetsDir, 'main-12345678.js');
        await writeFile(sourcePath, 'const value = "compress me";\n'.repeat(100));

        const plugin = precompressAssetsPlugin();
        plugin.configResolved({
            root,
            build: { outDir, assetsDir: 'static' },
        });
        await plugin.closeBundle();

        const files = (await readdir(assetsDir)).sort();
        expect(files).toEqual([
            'main-12345678.js',
            'main-12345678.js.br',
            'main-12345678.js.gz',
        ]);
    });
});
