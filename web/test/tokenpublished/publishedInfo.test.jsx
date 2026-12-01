// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';

afterEach(cleanup);

describe('PublishedInfo', () => {
    it('renders the full published object in source order', () => {
        const view = render(<PublishedInfo tis={{
            name: 'Velvet Duck',
            description: 'A tiny on-chain world.',
            website: 'https://example.com/project',
            categories: [
                { type: 'genre', data: 'arcade' },
                { type: 'platform', data: 'web' },
            ],
            files: [
                { title: 'Game', name: 'game.html', type: 'text/html' },
                { title: 'Poster', name: 'poster.webp', type: 'image/webp' },
            ],
        }} />);

        expect(view.getByRole('heading', { level: 2, name: 'Published information' }))
            .toBeTruthy();
        expect(view.getByRole('heading', { level: 3, name: 'Velvet Duck' })).toBeTruthy();
        expect(view.getByText('A tiny on-chain world.')).toBeTruthy();
        expect(view.getByRole('link', { name: 'https://example.com/project' }).href)
            .toBe('https://example.com/project');
        expect(view.getAllByText(/^(genre: arcade|platform: web)$/).map((tag) => tag.textContent))
            .toEqual(['genre: arcade', 'platform: web']);

        const files = view.container.querySelectorAll('li');
        expect([...files].map((file) => file.textContent))
            .toEqual(['Gamegame.htmltext/html', 'Posterposter.webpimage/webp']);
    });

    it('renders a rejected Website as text without an anchor', () => {
        const view = render(<PublishedInfo tis={{
            name: 'Unsafe link',
            website: 'javascript:alert(1)',
        }} />);
        const card = view.getByRole('heading', { name: 'Published information' })
            .closest('section');

        expect(within(card).getByText('javascript:alert(1)')).toBeTruthy();
        expect(within(card).queryByRole('link')).toBeNull();
    });

    it('links a file path only when the injected test accepts it', () => {
        const isFilePath = vi.fn((path) => path === '/files/7/raw');
        const view = render(<PublishedInfo
            tis={{ name: 'File link', website: '/files/7/raw' }}
            isFilePath={isFilePath}
        />);

        expect(view.getByRole('link', { name: '/files/7/raw' }).getAttribute('href'))
            .toBe('/files/7/raw');
        expect(isFilePath).toHaveBeenCalledOnce();
        expect(isFilePath).toHaveBeenCalledWith('/files/7/raw');

        view.rerender(<PublishedInfo
            tis={{ name: 'Rejected file link', website: '/files/8/raw' }}
            isFilePath={isFilePath}
        />);
        expect(view.queryByRole('link')).toBeNull();
        expect(view.getByText('/files/8/raw')).toBeTruthy();
    });

    it('omits empty Website, Categories, and Files blocks', () => {
        const view = render(<PublishedInfo tis={{ name: 'Name only' }} />);

        expect(view.getByRole('heading', { level: 3, name: 'Name only' })).toBeTruthy();
        expect(view.queryByText('Website')).toBeNull();
        expect(view.queryByText('Categories')).toBeNull();
        expect(view.queryByText('Files')).toBeNull();
    });
});
