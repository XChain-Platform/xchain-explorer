// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateTheme } from '#theme-format';

const testDir = dirname(fileURLToPath(import.meta.url));
const webDir = join(testDir, '../..');
const walletPin = JSON.parse(await readFile(join(webDir, 'wallet-pin.json'), 'utf8')).commit;
const themesDir = join(webDir, '.wallet-kit', walletPin, 'themes');
const themeFiles = (await readdir(themesDir))
    .filter((name) => name.endsWith('.json'))
    .sort();

describe('pinned wallet themes', () => {
    it('extracts JSON theme fixtures', () => {
        expect(themeFiles).not.toHaveLength(0);
    });

    it.each(themeFiles)('%s passes the pinned validator', async (themeFile) => {
        const json = JSON.parse(await readFile(join(themesDir, themeFile), 'utf8'));
        const result = validateTheme(json);

        expect(result.ok, JSON.stringify(result.errors, null, 2)).toBe(true);
    });
});
