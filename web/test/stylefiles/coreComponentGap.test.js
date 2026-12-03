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
const transactionPageSource = readFileSync(
    resolve(process.cwd(), 'web/src/pages/tx/TransactionPage.jsx'),
    'utf8',
);
const transactionHeaderSource = transactionPageSource.match(
    /function TransactionHeader[\s\S]*?(?=\nfunction actionDetailSegments)/,
)?.[0] ?? '';
const transactionContentSource = transactionPageSource.match(
    /function TransactionContent[\s\S]*?(?=\nexport function)/,
)?.[0] ?? '';

describe('core component gaps', () => {
    it('keeps the entity header card close to its tab strip', () => {
        const cardRule = entityHeaderSource.match(/^\.card \{([^}]*)\}/m)?.[1] ?? '';

        expect(cardRule).toContain('margin-bottom: var(--xc-space-2);');
    });

    it('keeps the transaction header card close to its tab strip', () => {
        const cardRule = entityHeaderSource.match(/^\.card \{([^}]*)\}/m)?.[1] ?? '';

        expect(transactionHeaderSource).toContain('<Card className={entityStyles.card}>');
        expect(transactionContentSource).toMatch(
            /<TransactionHeader[\s\S]*?\/>\s*<TransactionTabs/,
        );
        expect(cardRule).toContain('margin-bottom: var(--xc-space-2);');
    });
});
