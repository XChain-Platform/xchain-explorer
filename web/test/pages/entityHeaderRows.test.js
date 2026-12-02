// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
    resolve(process.cwd(), 'web/src/parts/entityHeader.module.css'),
    'utf8',
);

describe('shared entity header rows', () => {
    it('stacks each sheet column from the top', () => {
        const columnRule = css.match(/\.sheet\s*>\s*dl\s*\{([^}]*)\}/)?.[1] || '';

        expect(columnRule).toMatch(/align-content:\s*start\s*;/);
    });
});
