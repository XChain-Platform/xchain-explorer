// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const styles = [
    ['token', 'page', 'var(--xc-space-2) var(--xc-space-4)'],
    ['address', 'page', 'var(--xc-space-2) var(--xc-space-4)'],
    ['action', 'page', 'var(--xc-space-2) var(--xc-space-4)'],
    ['home', 'main', '0 var(--xc-space-4)'],
];

function topLevelRule(page, selector) {
    const source = readFileSync(
        resolve(process.cwd(), `web/src/pages/${page}/${page}.module.css`),
        'utf8',
    ).split('@media', 1)[0];

    return source.match(new RegExp(`^\\.${selector} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
}

describe('page top gaps', () => {
    it.each(styles)('keeps the %s page top gap at the component gap', (page, selector, padding) => {
        expect(topLevelRule(page, selector)).toContain(`padding-block: ${padding};`);
    });
});
