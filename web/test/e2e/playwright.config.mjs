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

export function e2eConfig({ env = {}, argv = [], configDir }) {
    const hasExternalBase = typeof env.E2E_BASE === 'string'
        && env.E2E_BASE.length > 0;
    const baseURL = hasExternalBase
        ? env.E2E_BASE.replace(/\/+$/, '')
        : DEFAULT_BASE_URL;
    const acceptance = argv.some((argument) => (
        String(argument).endsWith('acceptance.spec.mjs')
    ));
    const config = {
        testDir: configDir,
        testMatch: acceptance
            ? /acceptance\.spec\.mjs$/
            : /routes\.spec\.mjs$/,
        workers: 1,
        fullyParallel: false,
        outputDir: join(configDir, 'results'),
        reporter: [['list']],
        use: { baseURL },
    };

    if (!hasExternalBase) {
        config.webServer = {
            command: 'node web/tools/run.mjs build && node web/tools/run.mjs preview --host 127.0.0.1 --port 4173 --strictPort',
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
