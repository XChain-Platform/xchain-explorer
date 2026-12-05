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

function declarationsFor(selectorFragment) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.includes(selectorFragment))
        .map(([, , declarations]) => declarations)
        .join('\n');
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
        expect(declarationsFor(':global(.info) :global(.title)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
        expect(declarationsFor(':global(.opblock-summary-path)'))
            .toMatch(/color:\s*var\(--xc-[^)]+\)/);
        expect(declarationsFor(':global(.scheme-container)'))
            .toMatch(/background:\s*var\(--xc-card-bg\)/);
    });
});
