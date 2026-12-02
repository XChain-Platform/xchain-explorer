// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const entityHeaderSource = readFileSync(
    resolve(process.cwd(), 'web/src/parts/entityHeader.module.css'),
    'utf8',
).split('@media', 1)[0];
const txSource = readFileSync(
    resolve(process.cwd(), 'web/src/pages/tx/tx.module.css'),
    'utf8',
).split('@media', 1)[0];

describe('core component gaps', () => {
    it('keeps the entity header card close to its tab strip', () => {
        const cardRule = entityHeaderSource.match(/^\.card \{([^}]*)\}/m)?.[1] ?? '';

        expect(cardRule).toContain('margin-bottom: var(--xc-space-2);');
    });

    it('keeps transaction cards evenly spaced', () => {
        const mainRule = txSource.match(/^\.main \{([^}]*)\}/m)?.[1] ?? '';

        expect(mainRule).toContain('gap: var(--xc-space-2);');
    });

    it('keeps transaction details evenly spaced', () => {
        const detailGridRule = txSource.match(/^\.detailGrid \{([^}]*)\}/m)?.[1] ?? '';

        expect(detailGridRule).toContain('gap: var(--xc-space-2);');
    });
});
