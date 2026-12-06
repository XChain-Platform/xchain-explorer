// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import defaultConfig, { e2eConfig } from '../e2e/playwright.config.mjs';

const TEST_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../e2e');
const CONFIG_FILE = join(TEST_DIR, 'playwright.config.mjs');

describe('e2eConfig', () => {
    it('configures the local preview server by default', () => {
        const config = e2eConfig({ env: {}, argv: [], configDir: TEST_DIR });

        expect(config.use.baseURL).toBe('http://127.0.0.1:4173');
        expect(config.webServer).toEqual({
            command: 'node web/tools/run.mjs build && node web/tools/run.mjs preview --host 127.0.0.1 --port 4173 --strictPort',
            cwd: resolve(TEST_DIR, '../../..'),
            url: 'http://127.0.0.1:4173/',
            reuseExistingServer: false,
            timeout: 300000,
        });
    });

    it('uses a normalized external base without a web server', () => {
        const config = e2eConfig({
            env: { E2E_BASE: 'https://explorer-beta.xchain.io/' },
            argv: [],
            configDir: TEST_DIR,
        });

        expect(config.use.baseURL).toBe('https://explorer-beta.xchain.io');
        expect(config).not.toHaveProperty('webServer');
    });

    it('selects the route spec by default', () => {
        const { testMatch } = e2eConfig({
            env: {},
            argv: [],
            configDir: TEST_DIR,
        });

        expect(testMatch.test('routes.spec.mjs')).toBe(true);
        expect(testMatch.test('acceptance.spec.mjs')).toBe(false);
    });

    it('selects the acceptance spec from its command-line path', () => {
        const { testMatch } = e2eConfig({
            env: {},
            argv: ['web/test/e2e/acceptance.spec.mjs'],
            configDir: TEST_DIR,
        });

        expect(testMatch.test('routes.spec.mjs')).toBe(false);
        expect(testMatch.test('acceptance.spec.mjs')).toBe(true);
    });

    it('keeps execution serial and artifacts inside the e2e directory', () => {
        const config = e2eConfig({ env: {}, argv: [], configDir: TEST_DIR });

        expect(config.workers).toBe(1);
        expect(config.fullyParallel).toBe(false);
        expect(config.testDir).toBe(TEST_DIR);
        expect(config.outputDir).toBe(join(TEST_DIR, 'results'));
        expect(config.reporter).toEqual([['list']]);
        expect(config).not.toHaveProperty('retries');
        expect(config).not.toHaveProperty('timeout');
        expect(config).not.toHaveProperty('projects');
    });

    it('builds the default export from this e2e directory', () => {
        expect(defaultConfig.testDir).toBe(TEST_DIR);
    });

    it('has no dependency on the Playwright package', async () => {
        const source = await readFile(CONFIG_FILE, 'utf8');

        expect(source).not.toContain('@playwright/test');
    });
});
