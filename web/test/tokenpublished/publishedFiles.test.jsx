// Copyright © 2025-2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '../../src/api/client.js';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import networkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';

const ART = { type: 'svg', name: 'art.svg', data_ref: 'action:152858' };

afterEach(cleanup);

const show = (files, coin = 'BTC') => render(<PublishedInfo coin={coin} tis={{ files }} />);
const lines = (view) => [...view.container.querySelectorAll('li')].map((entry) => (
    [...entry.children].map((line) => line.textContent)
));

describe('files under Published information', () => {
    it('links a file to its own page and names it once', () => {
        const view = show([ART]);
        const link = view.getByRole('link', { name: 'art.svg' });

        expect(link.getAttribute('href')).toBe('/BTC/action/152858?tab=file');
        expect(link.getAttribute('title')).toBe('art.svg');
        expect(link.className).toContain('ellipsis');
        expect(link.closest('strong')).toBeTruthy();
        expect(lines(view)).toEqual([['art.svg', 'svg']]);
    });

    it('links the title and keeps the name when the two differ', () => {
        const view = show([{ ...ART, title: 'Original art' }]);

        expect(view.getAllByRole('link').map((link) => link.textContent)).toEqual(['Original art']);
        expect(lines(view)).toEqual([['Original art', 'art.svg', 'svg']]);
    });

    it.each([
        ['BTC', 'action:LTC:8', '/LTC/action/8?tab=file'],
        ['TDOGE', 'action:LTC:8', '/TLTC/action/8?tab=file'],
        ['TDOGE', 'action:8', '/TDOGE/action/8?tab=file'],
    ])('leads from %s with %s to %s', (coin, ref, href) => {
        const view = show([{ ...ART, data_ref: ref }], coin);
        expect(view.getByRole('link').getAttribute('href')).toBe(href);
    });

    it.each([
        undefined, null, 8, {}, '', 'action:', 'action:8/../9', 'https://example.test/art.svg', 'javascript:alert(1)',
    ])('leaves a file without a page of its own as text: %j', (ref) => {
        const view = show([{ ...ART, data_ref: ref, data: 'https://example.test/art.svg' }]);
        expect(view.queryByRole('link')).toBeNull();
        expect(lines(view)).toEqual([['art.svg', 'svg']]);
    });

    it('links nothing where the page names no known chain', () => {
        expect(show([ART], null).queryByRole('link')).toBeNull();
        cleanup();
        expect(show([ART], 'NOPE').queryByRole('link')).toBeNull();
    });

    it.each([{}, { asset: 'VELVETDUCK' }])('links the file on the token page, info file %j', async (extra) => {
        const client = {
            url: apiClient.url,
            read: async (endpoint) => endpoint === 'token' ? tokenFixture.body : { data: [] },
            readNetwork: async () => networkFixture.body,
            readCount: async () => ({ total: 0, data: [] }),
        };
        const view = render(<TokenPage coin="TDOGE" tick="VELVETDUCK" client={client}
            readMetadata={async () => ({ status: 200, text: JSON.stringify({ ...extra, name: 'Duck', files: [ART] }) })} />);
        expect((await view.findByRole('link', { name: 'art.svg' })).getAttribute('href'))
            .toBe('/TDOGE/action/152858?tab=file');
    });
});
