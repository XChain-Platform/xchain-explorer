// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StaticPage } from '../../src/templates/StaticPage.jsx';

function normalized(value) {
    return value.replace(/\s+/g, ' ').trim();
}

afterEach(cleanup);

describe('StaticPage', () => {
    it('renders the Terms source text from converted blocks', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/content/html/terms.html'), 'utf8');
        const sourceDocument = new DOMParser().parseFromString(source, 'text/html');
        const expected = normalized(sourceDocument.querySelector('.container').textContent);

        const { container } = render(<StaticPage staticPath="terms" />);

        const headings = container.querySelectorAll('h1');
        expect(headings).toHaveLength(1);
        expect(headings[0].textContent).toBe('Terms of Use');
        expect(headings[0].closest('header')).toBeTruthy();
        const updatedLine = screen.getByText('Last updated: October 23, 2025');
        const contentCard = container.querySelector('main section');
        expect(normalized(`${headings[0].textContent} ${updatedLine.textContent} ${contentCard.textContent}`))
            .toBe(expected);
    });

    it('renders links, strong text, images, and ordered-list numbering styles', () => {
        const page = {
            title: 'Blocks',
            blocks: [
                { type: 'heading', level: 3, children: ['Heading'] },
                {
                    type: 'paragraph',
                    children: [
                        { type: 'strong', children: ['Strong'] },
                        ' and ',
                        { type: 'link', href: '/privacy', children: ['linked'] },
                        ' text.',
                    ],
                },
                {
                    type: 'ordered-list',
                    style: 'upper-alpha',
                    items: [{ children: ['First'] }],
                },
                { type: 'image', src: '/images/example.png', alt: 'Example' },
            ],
        };

        const { container } = render(<StaticPage page={page} />);

        const headings = container.querySelectorAll('h1');
        expect(headings).toHaveLength(1);
        expect(headings[0].textContent).toBe(page.title);
        expect(headings[0].closest('header')).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Heading', level: 3 })).toBeTruthy();
        expect(screen.getByRole('strong')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'linked' }).getAttribute('href')).toBe('/privacy');
        expect(screen.getByRole('img', { name: 'Example' }).getAttribute('src'))
            .toBe('/images/example.png');
        expect(container.querySelector('ol').style.listStyleType).toBe('upper-alpha');
    });
});
