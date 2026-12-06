// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { releaseFacts } from './tools/releaseFacts.mjs';
import { precompressAssetsPlugin } from './tools/precompressAssets.mjs';
import { buildThemeFiles } from './tools/themeBuild.mjs';

const webDir = dirname(fileURLToPath(import.meta.url));
const explorerDir = resolve(webDir, '..');
const openapiFile = resolve(webDir, '../docs/openapi.json');
const walletPin = JSON.parse(await readFile(join(webDir, 'wallet-pin.json'), 'utf8')).commit;
const walletDir = process.env.XCHAIN_WALLET_DIR
    ? resolve(explorerDir, process.env.XCHAIN_WALLET_DIR)
    : resolve(explorerDir, '../xchain-wallet');
const kitDir = join(webDir, '.wallet-kit', walletPin);
const coreDir = join(kitDir, 'packages/core/src');
const reactPluginPath = join(walletDir, 'node_modules/@vitejs/plugin-react/dist/index.js');
const react = (await import(/* @vite-ignore */ pathToFileURL(reactPluginPath).href)).default;
const { validateTheme } = await import(
    /* @vite-ignore */ pathToFileURL(join(coreDir, 'theme/format/validateTheme.js')).href
);
const reactVersion = JSON.parse(
    await readFile(join(walletDir, 'node_modules/react/package.json'), 'utf8'),
).version;
const explorerCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: explorerDir,
    encoding: 'utf8',
}).trim();
const facts = await releaseFacts();

const coinCodes = ['BTC', 'DOGE', 'LTC', 'TBTC', 'TDOGE', 'TLTC', 'RBTC', 'RDOGE', 'RLTC'];
const proxyTarget = { target: 'https://explorer.xchain.io', changeOrigin: true };
const previewProxy = Object.fromEntries([
    ...coinCodes.map((coin) => [`/${coin}/api/`, proxyTarget]),
    ['/icon/', proxyTarget],
    ['/relay', proxyTarget],
]);

function kitModulePath(id) {
    const cleanId = id.split('?')[0];
    const path = relative(coreDir, cleanId);
    if (path.startsWith(`..${sep}`) || path === '..') return null;
    return path.split(sep).join('/');
}

function buildInfoPlugin() {
    return {
        name: 'xchain-build-info',
        generateBundle() {
            const kitModules = [...this.getModuleIds()]
                .map(kitModulePath)
                .filter(Boolean)
                .sort();
            const source = `${JSON.stringify({
                explorerCommit,
                walletPin,
                reactVersion,
                kitModules,
            }, null, 2)}\n`;
            this.emitFile({ type: 'asset', fileName: 'build-info.json', source });
        },
    };
}

export function openapiAssetPlugin() {
    return {
        name: 'xchain-openapi-asset',
        async generateBundle() {
            const source = await readFile(openapiFile);
            this.emitFile({ type: 'asset', fileName: 'openapi.json', source });
        },
        configureServer(server) {
            server.middlewares.use((request, response, next) => {
                if (request.method !== 'GET' || request.url !== '/openapi.json') {
                    next();
                    return;
                }
                readFile(openapiFile)
                    .then((source) => {
                        response.setHeader('Content-Type', 'application/json');
                        response.end(source);
                    })
                    .catch(next);
            });
        },
    };
}

export function copyThemeFiles({
    srcDir = join(kitDir, 'themes'),
    outDir = join(webDir, 'dist/themes'),
} = {}) {
    return buildThemeFiles({ srcDir, outDir, validate: validateTheme });
}

function themeFilesPlugin() {
    return {
        name: 'xchain-theme-files',
        closeBundle() {
            copyThemeFiles();
        },
    };
}

export default {
    root: webDir,
    plugins: [
        react(),
        buildInfoPlugin(),
        openapiAssetPlugin(),
        themeFilesPlugin(),
        precompressAssetsPlugin(),
    ],
    resolve: {
        alias: {
            '@xchain-wallet/core': coreDir,
            '#theme-format': join(coreDir, 'theme/format/validateTheme.js'),
        },
        dedupe: ['react', 'react-dom'],
    },
    server: {
        fs: { allow: [explorerDir, walletDir] },
    },
    preview: { proxy: previewProxy },
    cacheDir: '.vite',
    define: { __XCHAIN_RELEASE__: JSON.stringify(facts) },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (/\/node_modules\/(react|react-dom)(?:\/|$)/.test(id)) return 'vendor';
                    return undefined;
                },
            },
        },
    },
};
