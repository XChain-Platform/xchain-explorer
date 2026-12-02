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
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const testDir = dirname(fileURLToPath(import.meta.url));

it('leaves the stage button label visible', async () => {
    const css = await readFile(join(testDir, '../../src/pages/token/stage.module.css'), 'utf8');

    expect(css).not.toMatch(/\.p-stage-action\s+\.s-btn\s*>\s*span\s*{[^}]*display:\s*none;/s);
    expect(css).not.toMatch(/\.p-stage-action\s+\.s-btn::after\s*{[^}]*content:\s*attr\(aria-label\);/s);
});
