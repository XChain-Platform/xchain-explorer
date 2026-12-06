// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { constants, brotliCompressSync, gzipSync } from 'node:zlib';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const COMPRESSIBLE_EXTENSIONS = new Set(['.css', '.html', '.js', '.json', '.svg']);

async function compressibleFiles(directory, minBytes) {
    const files = [];
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await compressibleFiles(path, minBytes));
        } else if (entry.isFile() && COMPRESSIBLE_EXTENSIONS.has(extname(entry.name))) {
            const source = await readFile(path);
            if (source.byteLength > minBytes) files.push({ path, source });
        }
    }

    return files;
}

export async function precompressAssets({ assetsDir, minBytes = 1024 }) {
    const files = await compressibleFiles(assetsDir, minBytes);

    await Promise.all(files.flatMap(({ path, source }) => [
        writeFile(`${path}.br`, brotliCompressSync(source, {
            params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
        })),
        writeFile(`${path}.gz`, gzipSync(source, { level: 9 })),
    ]));
}

export function precompressAssetsPlugin({
    assetsDir: configuredAssetsDir,
    minBytes = 1024,
} = {}) {
    let assetsDir = configuredAssetsDir;

    return {
        name: 'xchain-precompress-assets',
        apply: 'build',
        configResolved(config) {
            assetsDir ??= resolve(
                config.root,
                config.build.outDir,
                config.build.assetsDir,
            );
        },
        async closeBundle() {
            assetsDir ??= resolve(import.meta.dirname, '../dist/assets');
            await precompressAssets({ assetsDir, minBytes });
        },
    };
}
