// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
    buildInfoPlugin,
    forbiddenKitModules,
    kitModulePaths
} from '../../tools/buildInfo.mjs';

const kitSrcDir = path.resolve('/tmp/xchain-wallet/packages/core/src');
const kitPath = relative => path.join(kitSrcDir, relative);

describe('kitModulePaths', () => {
    it('normalizes, filters, deduplicates and sorts Rollup module ids', () => {
        const button = kitPath('ui/Button.jsx');
        const ids = [
            button,
            `\0${kitPath('branding/logo.js')}`,
            `${kitPath('ui/tokens.css')}?inline`,
            button,
            path.resolve(kitSrcDir, '../outside.js'),
            `${kitSrcDir}-old/prefix.js`,
            'ui/relative.js'
        ];

        expect(kitModulePaths(ids, kitSrcDir)).toEqual([
            'branding/logo.js',
            'ui/Button.jsx',
            'ui/tokens.css'
        ]);
    });
});

describe('forbiddenKitModules', () => {
    it('returns forbidden paths in input order', () => {
        expect(forbiddenKitModules([
            'registry/index.js',
            'ui/Button.jsx',
            'crypto/counterwallet.js',
            'flows/send.js'
        ])).toEqual([
            'registry/index.js',
            'crypto/counterwallet.js',
            'flows/send.js'
        ]);
    });
});

describe('buildInfoPlugin', () => {
    it('emits one merged build-info asset for chunk modules', () => {
        const emitted = [];
        const plugin = buildInfoPlugin({
            explorerCommit: 'explorer-commit',
            walletPin: 'wallet-pin',
            reactVersion: '19.1.0',
            kitSrcDir
        });
        const bundle = {
            'one.js': {
                type: 'chunk',
                modules: {
                    [kitPath('ui/Button.jsx')]: {},
                    '/tmp/explorer/src/main.jsx': {}
                }
            },
            'two.js': {
                type: 'chunk',
                modules: {
                    [`${kitPath('branding/logo.js')}?url`]: {},
                    [kitPath('ui/Button.jsx')]: {}
                }
            },
            'style.css': {
                type: 'asset',
                source: 'body {}'
            }
        };

        plugin.generateBundle.call({
            emitFile(file) {
                emitted.push(file);
            }
        }, {}, bundle);

        expect(emitted).toHaveLength(1);
        expect(emitted[0]).toMatchObject({
            type: 'asset',
            fileName: 'build-info.json'
        });
        expect(JSON.parse(emitted[0].source)).toEqual({
            explorerCommit: 'explorer-commit',
            walletPin: 'wallet-pin',
            react: '19.1.0',
            kitModules: ['branding/logo.js', 'ui/Button.jsx']
        });
        expect(emitted[0].source).toBe(`${JSON.stringify({
            explorerCommit: 'explorer-commit',
            walletPin: 'wallet-pin',
            react: '19.1.0',
            kitModules: ['branding/logo.js', 'ui/Button.jsx']
        }, null, 2)}\n`);
    });
});
