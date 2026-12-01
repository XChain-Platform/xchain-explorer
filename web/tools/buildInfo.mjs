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

export function kitModulePaths(moduleIds, kitSrcDir) {
    const modules = new Set();

    for (const id of moduleIds) {
        if (typeof id !== 'string') continue;

        const withoutNul = id.startsWith('\0') ? id.slice(1) : id;
        const queryIndex = withoutNul.indexOf('?');
        const modulePath = queryIndex === -1
            ? withoutNul
            : withoutNul.slice(0, queryIndex);

        if (!path.isAbsolute(modulePath)) continue;

        const relative = path.relative(kitSrcDir, modulePath);
        if (
            !relative
            || relative === '..'
            || relative.startsWith(`..${path.sep}`)
            || path.isAbsolute(relative)
        ) {
            continue;
        }

        modules.add(relative.split(path.sep).join(path.posix.sep));
    }

    return [...modules].sort();
}

export function forbiddenKitModules(paths) {
    const forbiddenPrefixes = ['registry/', 'crypto/', 'flows/'];
    return paths.filter(modulePath => (
        forbiddenPrefixes.some(prefix => modulePath.startsWith(prefix))
    ));
}

export function buildInfoPlugin({
    explorerCommit,
    walletPin,
    reactVersion,
    kitSrcDir
}) {
    return {
        name: 'xchain-build-info',
        generateBundle(options, bundle) {
            const moduleIds = [];

            for (const output of Object.values(bundle)) {
                if (output.type === 'chunk') {
                    moduleIds.push(...Object.keys(output.modules));
                }
            }

            const source = `${JSON.stringify({
                explorerCommit,
                walletPin,
                react: reactVersion,
                kitModules: kitModulePaths(moduleIds, kitSrcDir)
            }, null, 2)}\n`;

            this.emitFile({
                type: 'asset',
                fileName: 'build-info.json',
                source
            });
        }
    };
}
