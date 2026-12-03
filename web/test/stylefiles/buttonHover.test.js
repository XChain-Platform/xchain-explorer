// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(
    resolve(process.cwd(), 'web/src/parts/parts.module.css'),
    'utf8',
);
const selectors = [
    '.viewButton:hover',
    '.viewButton:focus-visible',
    '.viewButton:active',
    '.headerAction:hover',
    '.headerAction:focus-visible',
];

function ruleBodies(selector) {
    const rules = source.matchAll(/([^{}]+)\{([^{}]*)\}/g);
    const bodies = [];

    for (const [, selectorList, body] of rules) {
        if (selectorList.split(',').some(candidate => candidate.trim() === selector)) {
            bodies.push(body);
        }
    }

    return bodies.join('\n');
}

describe('button-style link decoration', () => {
    it.each(selectors)('keeps %s text free of underlines', selector => {
        expect(ruleBodies(selector)).toMatch(/text-decoration:\s*none\s*!important\s*;/);
    });
});
