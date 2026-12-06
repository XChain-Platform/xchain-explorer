// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
    resolve(process.cwd(), 'web/src/style-guide/styleGuide.module.css'),
    'utf8',
);

describe('style guide width', () => {
    it('lets the page use the full site content width', () => {
        const pageRule = source.match(/^\.page \{([^}]*)\}/m)?.[1] ?? '';

        expect(pageRule).not.toMatch(/\bmax-width\s*:/);
        expect(pageRule).toMatch(/\bgrid-template-columns\s*:\s*minmax\(0, 1fr\)/);
    });
});
