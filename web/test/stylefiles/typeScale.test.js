// @vitest-environment node
// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const explorerTypeSource = readFileSync(
    resolve(process.cwd(), 'web/src/explorerType.css'),
    'utf8',
);
const mainSource = readFileSync(resolve(process.cwd(), 'web/src/main.jsx'), 'utf8');
const footerSource = readFileSync(
    resolve(process.cwd(), 'web/src/shell/footer.module.css'),
    'utf8',
);

describe('explorer type scale', () => {
    it('overrides the wallet type tokens for the explorer', () => {
        const rootRule = explorerTypeSource.match(/^:root \{([^}]*)\}/m)?.[1] ?? '';

        expect(rootRule).toContain('--xc-text-xs: 0.75rem;');
        expect(rootRule).toContain('--xc-text-sm: 0.875rem;');
        expect(rootRule).toContain('--xc-text-md: 1rem;');
        expect(rootRule).toContain('--xc-text-lg: 1.125rem;');
        expect(rootRule).toContain('--xc-type-body-size: var(--xc-text-md);');
    });

    it('uses the medium explorer type token for body text', () => {
        const bodyRule = explorerTypeSource.match(/^body \{([^}]*)\}/m)?.[1] ?? '';

        expect(bodyRule).toContain('font-size: var(--xc-text-md);');
    });

    it('loads explorer overrides after wallet tokens', () => {
        expect(mainSource).toMatch(
            /import '@xchain-wallet\/core\/ui\/tokens\.css';\nimport '\.\/explorerType\.css';/,
        );
    });

    it('uses medium text for footer link headings', () => {
        const linkHeadingRule = footerSource.match(/^\.column h2 \{([^}]*)\}/m)?.[1] ?? '';

        expect(linkHeadingRule).toContain('font-size: var(--xc-text-md);');
    });
});
