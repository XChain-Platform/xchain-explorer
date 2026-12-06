/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_BASE_URL = 'http://127.0.0.1:4173';
const ROUTE_SPEC = /routes\.spec\.mjs$/;
const ACCEPTANCE_SPEC = /acceptance\.spec\.mjs$/;
const PREVIEW_COMMAND = [
    'node web/tools/run.mjs build',
    'node web/tools/run.mjs preview --host 127.0.0.1 --port 4173 --strictPort',
].join(' && ');

function externalBaseURL(env) {
    if (typeof env.E2E_BASE !== 'string') return null;
    return env.E2E_BASE.trim().replace(/\/+$/, '') || null;
}

function acceptanceRequested(argv) {
    return argv.some((argument) => {
        const value = String(argument).replaceAll('\\', '/');
        return value === '--acceptance' || value.endsWith('/acceptance.spec.mjs');
    });
}

export function e2eConfig({ env = {}, argv = [], configDir }) {
    const externalBase = externalBaseURL(env);
    const baseURL = externalBase ?? DEFAULT_BASE_URL;
    const config = {
        testDir: configDir,
        testMatch: acceptanceRequested(argv) ? ACCEPTANCE_SPEC : ROUTE_SPEC,
        workers: 1,
        fullyParallel: false,
        outputDir: join(configDir, 'results'),
        reporter: [['list']],
        use: { baseURL },
    };

    if (!externalBase) {
        config.webServer = {
            command: PREVIEW_COMMAND,
            cwd: resolve(configDir, '../../..'),
            url: `${DEFAULT_BASE_URL}/`,
            reuseExistingServer: false,
            timeout: 300000,
        };
    }

    return config;
}

const configDir = dirname(fileURLToPath(import.meta.url));

export default e2eConfig({
    env: process.env,
    argv: process.argv,
    configDir,
});
