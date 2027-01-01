// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DetailsTab } from '../../src/pages/token/DetailsTab.jsx';
import { TokenPage } from '../../src/pages/token/TokenPage.jsx';
import { TIS_EXAMPLE_URL, TIS_GUIDE_URL } from '../../src/pages/token/EmptyOverview.jsx';
import tokenFixture from '../fixtures/testnet/TDOGE_api_token_VELVETDUCK-65cf8737504e.json';
import networkFixture from '../fixtures/testnet/TDOGE_api_network-7c19858413bf.json';

const DESCRIPTION = '1Date\nSubmission\nName\n\n2Date\nSubmission\nName';
const NO_FILE = 'No file is linked yet. Link a Token Information Standard (TIS) file to add a website, categories and files.';
const testDir = dirname(fileURLToPath(import.meta.url));

afterEach(cleanup);

function tokenWith(description) {
    return {
        ...tokenFixture.body,
        info: { ...tokenFixture.body.info, tick: 'GODJEKAF', description },
    };
}

async function overview(description, readMetadata = vi.fn()) {
    const client = {
        read: vi.fn(async (endpoint) => (
            endpoint === 'token' ? tokenWith(description) : { data: [] }
        )),
        readNetwork: vi.fn(async () => networkFixture.body),
        readCount: vi.fn(async () => ({ data: [], total: 0 })),
    };
    const view = render(<TokenPage
        coin="TDOGE" tick="GODJEKAF" client={client} readMetadata={readMetadata}
    />);
    const heading = await view.findByRole('heading', { name: 'Published information' });
    return { view, card: heading.closest('section'), readMetadata };
}

describe('token descriptions', () => {
    it('preserves Details line breaks with styling confined to the Description row', async () => {
        const view = render(<DetailsTab token={tokenWith(DESCRIPTION)} />);
        const description = view.getByText('Description', { selector: 'dt' })
            .nextElementSibling;
        expect(description.textContent).toBe(DESCRIPTION);
        expect(description.firstElementChild?.className).toMatch(/description/);
        view.rerender(<DetailsTab token={tokenWith(`<script>alert(1)</script>\n${'x'.repeat(12000)}`)} />);
        expect(description.querySelector('script')).toBeNull();
        expect(description.textContent).toContain('<script>alert(1)</script>\n');
        for (const label of view.container.querySelectorAll('dt')) {
            if (label.textContent === 'Description') continue;
            expect(label.nextElementSibling.querySelector('[class*="description"]')).toBeNull();
        }
        const css = await readFile(join(testDir, '../../src/pages/token/token.module.css'), 'utf8');
        expect(css).toMatch(/\.description\s*{[^}]*white-space:\s*pre-wrap;/s);
        expect(css).toMatch(/\.description\s*{[^}]*overflow-wrap:\s*anywhere;/s);
    });

    it('shows the plain description while keeping remaining hints and guide links', async () => {
        const { card, readMetadata } = await overview(DESCRIPTION);
        expect(card.querySelector('[class*="p-description"]')?.textContent).toBe(DESCRIPTION);
        expect(within(card).queryByText('Add a description')).toBeNull();
        expect(within(card).queryByText(/Nothing published yet/)).toBeNull();
        expect(within(card).getByText(NO_FILE)).toBeTruthy();
        for (const label of ['Add a website link', 'Add categories', 'Add files']) {
            expect(within(card).getByText(label)).toBeTruthy();
        }
        expect(within(card).getByRole('link', { name: 'Read the TIS guide' }).getAttribute('href'))
            .toBe(TIS_GUIDE_URL);
        expect(within(card).getByRole('link', { name: 'See an example file' }).getAttribute('href'))
            .toBe(TIS_EXAMPLE_URL);
        expect(readMetadata).not.toHaveBeenCalled();
    });

    it.each([null, undefined, '', ' \n '])('keeps the empty overview for %j', async (description) => {
        const { card } = await overview(description);
        expect(within(card).getByText(/Nothing published yet/)).toBeTruthy();
        expect(within(card).getByText('Add a description')).toBeTruthy();
        expect(card.querySelector('[class*="p-description"]')).toBeNull();
    });

    it.each([
        'https://example.test/token.json',
        'action:7',
        'action:DOGE:7',
        'ipfs://cid',
        'ar:document',
    ])('does not show an unreadable link as prose: %s', async (description) => {
        const { card, readMetadata } = await overview(description, vi.fn().mockRejectedValue(new Error('unreadable')));
        expect(card.querySelector('[class*="p-description"]')).toBeNull();
        expect(within(card).queryByText(description)).toBeNull();
        expect(within(card).queryByText(NO_FILE)).toBeNull();
        expect(within(card).getByText(/The linked file could not be read/)).toBeTruthy();
        expect(readMetadata).toHaveBeenCalledTimes(1);
    });

    it.each([
        'https://example.test/image.png',
        'https://example.test/movie.mp4',
        ' HTTPS://example.test/image.png ',
        'https://example.test',
        `ord:${'a'.repeat(64)}`,
    ])('keeps the original overview when no read is attempted: %s', async (description) => {
        const { card, readMetadata } = await overview(description);
        expect(card.querySelector('[class*="p-description"]')).toBeNull();
        expect(within(card).getByText(/Nothing published yet/)).toBeTruthy();
        expect(within(card).getByText('Add a description')).toBeTruthy();
        expect(within(card).queryByText(/could not be read|No file is linked/)).toBeNull();
        expect(readMetadata).not.toHaveBeenCalled();
    });

    it.each([
        ['https://example.com is our site, come and visit', null],
        ['ar: the noble gas', 'https://arweave.net/the noble gas'],
        ['https://example.test/token.json is our site', null],
        ['https://example.test/token.json?title=is our site', 'https://example.test/token.json?title=is our site'],
    ])('shows a link followed by prose after no metadata loaded: %s', async (description, url) => {
        const { card, readMetadata } = await overview(description,
            vi.fn().mockRejectedValue(new Error('unreadable')));
        expect(card.querySelector('[class*="p-description"]')?.textContent).toBe(description);
        expect(within(card).queryByText('Add a description')).toBeNull();
        expect(within(card).queryByText(/could not be read/)).toBeNull();
        if (url === null) expect(readMetadata).not.toHaveBeenCalled();
        else expect(readMetadata).toHaveBeenCalledWith({ url, coin: 'TDOGE', tick: 'GODJEKAF' });
    });

    it.each(['https://example.test/token.json', 'action:7', 'ar: the noble gas'])('keeps loaded content for %s', async (description) => {
        const { card } = await overview(description, vi.fn().mockResolvedValue({
            status: 200,
            text: JSON.stringify({ name: 'Published name', description: DESCRIPTION }),
        }));
        expect(within(card).getByRole('heading', { name: 'Published name' })).toBeTruthy();
        expect(card.querySelector('[class*="p-description"]')?.textContent).toBe(DESCRIPTION);
        expect(within(card).queryByText(/No file is linked|could not be read|Nothing published/)).toBeNull();
        expect(within(card).queryByText('Add a website link')).toBeNull();
    });

    it('keeps the loaded empty TIS view without falling back to the link', async () => {
        const { card } = await overview('https://example.test/token.json', vi.fn().mockResolvedValue({
            status: 200, text: '{}',
        }));
        expect(card.querySelector('[class*="p-description"]')).toBeNull();
        expect(within(card).getByText(/Nothing published yet/)).toBeTruthy();
        expect(within(card).queryByText(/could not be read/)).toBeNull();
    });

    it('does not display an unverified metadata link as a description', async () => {
        const { card } = await overview(`https://example.test/token.json;${'ab'.repeat(32)}`,
            vi.fn().mockResolvedValue({ status: 502, text: '{"code":"RELAY_HASH_MISMATCH"}' }));
        expect(card.querySelector('[class*="p-description"]')).toBeNull();
        expect(within(card).getByText(/The linked file could not be read/)).toBeTruthy();
    });

    it('renders thousands of untrusted characters as text with wrapping rules', async () => {
        const description = `<img src=x onerror=alert(1)>\n${'x'.repeat(6000)}\nhttps://example.test/${'y'.repeat(6000)}`;
        const { card } = await overview(description);
        fireEvent.click(within(card).getByRole('button', { name: 'Show all' }));
        expect(card.querySelector('[class*="p-description"]')?.textContent).toBe(description);
        expect(card.querySelector('img, script')).toBeNull();
        const css = await readFile(join(testDir, '../../src/pages/token/publishedInfo.module.css'), 'utf8');
        expect(css).toMatch(/\.p-description\s*{[^}]*white-space:\s*pre-wrap;/s);
        expect(css).toMatch(/\.plainDescription\s*{[^}]*white-space:\s*pre-wrap;/s);
        expect(css).toMatch(/\.plainDescription\s*{[^}]*overflow-wrap:\s*anywhere;/s);
    });
});
