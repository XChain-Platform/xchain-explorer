// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { configDefaults } from 'vitest/config';

const webDir = dirname(fileURLToPath(import.meta.url));
const explorerDir = resolve(webDir, '..');
const walletPin = JSON.parse(await readFile(join(webDir, 'wallet-pin.json'), 'utf8')).commit;
const walletDir = process.env.XCHAIN_WALLET_DIR
    ? resolve(explorerDir, process.env.XCHAIN_WALLET_DIR)
    : resolve(explorerDir, '../xchain-wallet');
const coreDir = join(webDir, '.wallet-kit', walletPin, 'packages/core/src');
const reactPluginPath = join(walletDir, 'node_modules/@vitejs/plugin-react/dist/index.js');
const react = (await import(/* @vite-ignore */ pathToFileURL(reactPluginPath).href)).default;

export default {
    root: webDir,
    plugins: [react()],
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
    cacheDir: '.vite',
    test: {
        environment: 'jsdom',
        exclude: [...configDefaults.exclude, 'test/e2e/**'],
        setupFiles: ['test/setup/urlState.js'],
    },
};
