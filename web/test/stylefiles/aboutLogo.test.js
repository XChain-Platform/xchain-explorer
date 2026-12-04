// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const aboutSource = readFileSync(
    resolve(process.cwd(), 'web/src/pages/about/about.module.css'),
    'utf8',
);

function ruleBody(source, selector) {
    const rules = source.matchAll(/([^{}]+)\{([^{}]*)\}/g);

    for (const [, selectorList, body] of rules) {
        if (selectorList.split(',').some(candidate => candidate.trim() === selector)) {
            return body;
        }
    }

    return '';
}

describe('About page logo', () => {
    it('centres the logo horizontally', () => {
        const logoRule = ruleBody(aboutSource, '.logo');

        expect(logoRule).toMatch(/display:\s*block\s*;/);
        expect(logoRule).toMatch(/margin-left:\s*auto\s*;/);
        expect(logoRule).toMatch(/margin-right:\s*auto\s*;/);
    });
});
