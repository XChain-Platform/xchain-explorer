// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiHero } from '../../../src/pages/api/ApiHero.jsx';

afterEach(cleanup);

describe('ApiHero', () => {
    it('renders the API introduction and links', () => {
        render(<ApiHero endpointCount={261} groupCount={17} />);

        expect(screen.getByRole('heading', {
            level: 1,
            name: 'The API behind the XChain SDK and the XChain wallet.',
        })).toBeTruthy();

        const links = [
            ['Get the SDK', 'https://www.npmjs.com/package/@dankest-llc/xchain-sdk'],
            ['Browse endpoints', '#what-you-can-read'],
            ['openapi.json', '/openapi.json'],
            ['llms.txt', 'https://docs.xchain.io/llms.txt'],
        ];

        for (const [name, href] of links) {
            expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(href);
        }
    });

    it('renders the endpoint and group counts passed in', () => {
        render(<ApiHero endpointCount={314} groupCount={19} />);

        expect(screen.getByText('314')).toBeTruthy();
        expect(screen.getByText('19')).toBeTruthy();
        expect(screen.getByText('endpoints')).toBeTruthy();
        expect(screen.getByText('groups')).toBeTruthy();
    });
});
