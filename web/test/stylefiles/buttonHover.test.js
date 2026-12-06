// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const partsSource = readFileSync(
    resolve(process.cwd(), 'web/src/parts/parts.module.css'),
    'utf8',
);
const aboutSource = readFileSync(
    resolve(process.cwd(), 'web/src/pages/about/about.module.css'),
    'utf8',
);
const selectors = [
    ['.viewButton:hover', partsSource],
    ['.viewButton:focus-visible', partsSource],
    ['.viewButton:active', partsSource],
    ['.headerAction:hover', partsSource],
    ['.headerAction:focus-visible', partsSource],
    ['.button:hover', aboutSource],
    ['.button:focus-visible', aboutSource],
    ['.button:active', aboutSource],
    ['.primaryButton:hover', aboutSource],
    ['.primaryButton:focus-visible', aboutSource],
    ['.primaryButton:active', aboutSource],
    ['a.tile:hover', aboutSource],
    ['a.tile:focus-visible', aboutSource],
    ['a.tile:active', aboutSource],
];

function ruleBodies(source, selector) {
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
    it.each(selectors)('keeps %s text free of underlines', (selector, source) => {
        expect(ruleBodies(source, selector)).toMatch(
            /text-decoration:\s*none\s*!important\s*;/,
        );
    });
});
