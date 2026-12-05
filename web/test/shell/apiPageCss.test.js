// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const stylesheet = readFileSync(
    new URL('../../src/shell/apiPage.module.css', import.meta.url),
    'utf8',
);

function declarationsFor(selectorFragment) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.includes(selectorFragment))
        .map(([, , declarations]) => declarations)
        .join('\n');
}

describe('API page stylesheet', () => {
    it('defines the local API documentation root', () => {
        expect(stylesheet).toMatch(/(?:^|\n)\.apiDoc\s*\{/);
    });

    it('uses theme tokens for Swagger text', () => {
        expect(declarationsFor(':global(.swagger-ui) :global(.info) :global(.title)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
        expect(declarationsFor(':global(.opblock) :global(.opblock-summary-path)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
    });

    it('uses the card token for the scheme panel without a shadow', () => {
        const declarations = declarationsFor(
            ':global(.swagger-ui) :global(.scheme-container)',
        );

        expect(declarations).toContain('background: var(--xc-card-bg)');
        expect(declarations).toContain('box-shadow: none');
    });

    it('uses the border token for operation blocks', () => {
        expect(declarationsFor(
            '.apiDoc :global(.swagger-ui) :global(.opblock)',
        ))
            .toContain('border-color: var(--xc-border)');
    });

    it('contains no hex colors', () => {
        expect(stylesheet).not.toMatch(/#[\da-f]{3,8}\b/i);
    });
});
