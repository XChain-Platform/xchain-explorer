// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readStyle = path => readFileSync(resolve(process.cwd(), path), 'utf8');
const entityHeaderSource = readStyle('web/src/parts/entityHeader.module.css');
const partsSource = readStyle('web/src/parts/parts.module.css');
const [topLevelSource, mobileSource = ''] = entityHeaderSource.split('@media (max-width: 720px)');
const ruleBody = (source, selector) =>
    source.split(`${selector} {`, 2)[1]?.split('}', 1)[0] ?? '';
const lineValue = 'color-mix(in srgb, var(--xc-border) 30%, transparent)';

describe('sheet lines', () => {
    it('keeps entity header T lines at row-line strength', () => {
        const sheetRule = ruleBody(topLevelSource, '.sheet');

        expect(sheetRule).toContain(`--xc-entity-sheet-line: ${lineValue};`);
        expect(sheetRule).toContain('border-top: 1px solid var(--xc-entity-sheet-line);');
        expect(ruleBody(topLevelSource, '.sheet > dl + dl')).toContain(
            'border-left: 1px solid var(--xc-entity-sheet-line);',
        );
        expect(ruleBody(mobileSource, '.sheet > dl + dl')).toContain(
            'border-top: 1px solid var(--xc-entity-sheet-line);',
        );
    });

    it('matches the shared sheet row line', () => {
        const border = ruleBody(partsSource, '.sheetRow')
            .match(/border-bottom:\s*([^;]+);/)?.[1]
            ?.replace(/\s+/g, ' ')
            .replace(/var\(\s+/g, 'var(');

        expect(
            border?.includes('var(--xc-entity-sheet-line') || border === `1px solid ${lineValue}`,
        ).toBe(true);
    });
});
