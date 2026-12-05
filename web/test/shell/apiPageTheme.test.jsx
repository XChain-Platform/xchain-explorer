// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import styles from '../../src/shell/apiPage.module.css';
import { Router } from '../../src/shell/Router.jsx';

const stylesheet = readFileSync(
    resolve(process.cwd(), 'web/src/shell/apiPage.module.css'),
    'utf8',
);
const stylesheetWithoutComments = stylesheet.replace(/\/\*[\s\S]*?\*\//g, '');

function declarationsFor(selectorFragment) {
    return [...stylesheetWithoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.includes(selectorFragment))
        .map(([, , declarations]) => declarations)
        .join('\n');
}

function selectorsFor(selectorFragment) {
    return [...stylesheetWithoutComments.matchAll(/([^{}]+)\{[^{}]*\}/g)]
        .flatMap(([, selectors]) => selectors.split(','))
        .map((selector) => selector.trim())
        .filter((selector) => selector.includes(selectorFragment));
}

afterEach(cleanup);

describe('API page theme', () => {
    it('wraps Swagger UI in the themed module class', () => {
        window.history.replaceState(null, '', '/api');
        const { container } = render(<Router config={{ defaultNetwork: 'testnet' }} />);

        const swagger = container.querySelector('#swagger-ui');

        expect(swagger).toBeTruthy();
        expect(swagger.parentElement.classList).toContain(styles.apiDoc);
    });

    it('uses explorer theme tokens for Swagger text and panels', () => {
        expect(declarationsFor(':global(.swagger-ui) :global(.info) :global(.title)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
        expect(declarationsFor(':global(.opblock) :global(.opblock-summary-path)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
        expect(declarationsFor(':global(.swagger-ui) :global(.scheme-container)'))
            .toMatch(/background:\s*var\(--xc-card-bg\)/);
    });

    it('scopes painted Swagger selectors more strongly than the stock stylesheet', () => {
        const paintedRules = [...stylesheetWithoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
            .filter(([, selectors, declarations]) => (
                selectors.trim() !== '.apiDoc'
                && /(?:^|;)\s*(?:color|background(?:-color)?)\s*:/.test(declarations)
            ));

        expect(paintedRules.length).toBeGreaterThan(0);
        for (const [selectors] of paintedRules) {
            for (const selector of selectors.split(',')) {
                expect(selector).toContain('.apiDoc');
                expect(selector).toContain(':global(.swagger-ui)');
            }
        }

        const titleSelector = selectorsFor(':global(.info) :global(.title)')[0];
        const schemeSelector = selectorsFor(':global(.scheme-container)')[0];

        expect(titleSelector.match(/\.[\w-]+/g)).toHaveLength(4);
        expect(schemeSelector.match(/\.[\w-]+/g)).toHaveLength(3);
    });
});
