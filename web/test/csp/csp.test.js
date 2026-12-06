// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';
import { CSP, cspDirectives } from '../../tools/csp.mjs';

const EXPECTED_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; frame-src 'self' https:; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests";

describe('Content-Security-Policy', () => {
    it('matches the preview host policy exactly', () => {
        expect(CSP).toBe(EXPECTED_CSP);
    });

    it('exposes all directives once and in order', () => {
        const directives = cspDirectives();
        const names = Object.keys(directives);
        const declaredNames = CSP.split('; ').map((directive) => directive.split(' ')[0]);

        expect(Object.isFrozen(directives)).toBe(true);
        expect(names).toEqual([
            'default-src',
            'script-src',
            'style-src',
            'img-src',
            'media-src',
            'frame-src',
            'connect-src',
            'font-src',
            'object-src',
            'base-uri',
            'form-action',
            'frame-ancestors',
            'upgrade-insecure-requests'
        ]);
        expect(declaredNames).toEqual(names);
        expect(new Set(declaredNames).size).toBe(declaredNames.length);
    });

    it('keeps the required restrictions', () => {
        const directives = cspDirectives();

        expect(directives['form-action']).toEqual(["'self'"]);
        expect(directives['object-src']).toEqual(["'none'"]);
        expect(directives['frame-ancestors']).toEqual(["'self'"]);
        expect(directives['upgrade-insecure-requests']).toEqual([]);
    });

    it('does not allow unsafe evaluation or wildcard sources', () => {
        const sources = Object.values(cspDirectives()).flat();

        expect(sources).not.toContain("'unsafe-eval'");
        expect(sources).not.toContain('*');
    });
});
