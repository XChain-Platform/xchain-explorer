// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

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
        expect(view.getByText((_, element) => element.tagName === 'P' && element.textContent === 'A tiny on-chain world.')).toBeTruthy();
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


describe('PublishedInfo text containment', () => {
    it('keeps a cut website link complete with safe relationship attributes', () => {
        const website = 'https://example.com/' + 'x'.repeat(200);
        let width = 80;
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(800);
        const view = render(<PublishedInfo tis={{ website }} />);
        const link = view.getByRole('link', { name: website });

        expect(link.className).toContain('ellipsis');
        expect(link.getAttribute('tabindex')).toBe('0');
        expect(link.getAttribute('title')).toBe(website);
        expect(link.textContent).toBe(website);
        expect(link.getAttribute('href')).toBe(website);
        expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
        expect(view.container.querySelectorAll('a')).toHaveLength(1);

        act(() => { width = 900; window.dispatchEvent(new Event('resize')); });
        expect(link.hasAttribute('tabindex')).toBe(false);
        expect(link.getAttribute('href')).toBe(website);
        expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');
    });

    it.each([['short', 'ltr'], ['x'.repeat(200), 'ltr'], ['ش'.repeat(200), 'rtl']])(
        'keeps standalone values complete without unmeasured tab stops: %s', (piece, direction) => {
            const website = 'https://example.com/' + piece;
            const category = 'genre: ' + piece;
            const view = render(<div dir={direction}><PublishedInfo tis={{
                name: piece,
                website,
                categories: [{ type: 'genre', data: piece }],
                files: [{ title: 'Title ' + piece, name: 'File ' + piece, type: 'Type ' + piece }],
            }} /></div>);
            for (const value of [piece, website, category, 'Title ' + piece, 'File ' + piece, 'Type ' + piece]) {
                const element = view.getByTitle(value);
                expect(element.textContent).toBe(value);
                expect(element.className).toContain('ellipsis');
                expect(element.hasAttribute('tabindex')).toBe(false);
            }
            expect(view.getByRole('link', { name: website }).getAttribute('href')).toBe(new URL(website).href);
        },
    );

    it.each([undefined, '', null])('omits an empty published name: %s', (name) => {
        const view = render(<PublishedInfo tis={{ name, website: 'https://example.com' }} />);
        expect(view.queryByRole('heading', { level: 3 })).toBeNull();
        expect(view.container.querySelector('[tabindex]')).toBeNull();
        expect(view.getByRole('link').textContent).toBe('https://example.com');
    });

    it.each([false, true])('keeps the full paragraph without tooltips, plain=%s', (plain) => {
        const piece = 'https://example.com/' + 'x'.repeat(200);
        const description = 'Words before ' + piece + ' words after\nNext line stays.';
        const view = render(<PublishedInfo
            tis={plain ? null : { description }}
            plainDescription={plain ? description : null}
        />);
        const element = view.container.querySelector('p');
        expect(element.textContent).toBe(description);
        expect(element.hasAttribute('title')).toBe(false);
        expect(element.querySelector('[title]')).toBeNull();
        expect(element.childElementCount).toBe(0);
        expect(element.className).not.toContain('ellipsis');
    });
});
