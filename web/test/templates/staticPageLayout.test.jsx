// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { StaticPage } from '../../src/templates/StaticPage.jsx';
import { configs as termsConfigs } from '../../src/templates/static/terms.js';

const termsConfig = termsConfigs.find(({ path }) => path === 'terms');

function normalized(value) {
    return value.replace(/\s+/g, ' ').trim();
}

function textOf(node) {
    if (typeof node === 'string') return node;
    if (!node || typeof node !== 'object') return '';
    if (node.items) return node.items.map(textOf).join(' ');
    return (node.children ?? []).map(textOf).join('');
}

function slug(value) {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

afterEach(cleanup);

describe('StaticPage layout', () => {
    it.each([
        ['staticPath lookup', () => <StaticPage staticPath="terms" />],
        ['registered page prop', () => <StaticPage page={termsConfig} />],
    ])('renders the terms navigation and reading layout by %s', (_name, renderPage) => {
        const { container } = render(renderPage());
        const headingBlocks = termsConfig.blocks.filter((block) => block.type === 'heading');
        const expectedHeadingTexts = headingBlocks.map((heading) => normalized(textOf(heading)));
        const expectedIds = expectedHeadingTexts.map(slug);
        const navigation = screen.getByRole('navigation', { name: 'On this page' });
        const links = within(navigation).getAllByRole('link');

        expect(within(navigation).getByText('On this page')).toBeTruthy();
        expect(links).toHaveLength(10);
        expect(links.map((link) => link.textContent)).toEqual(expectedHeadingTexts);
        expect(links.map((link) => link.getAttribute('href')))
            .toEqual(expectedIds.map((id) => `#${id}`));

        const contentCard = container.querySelector('main section');
        const headings = Array.from(contentCard.querySelectorAll('h2, h3, h4, h5, h6'));
        expect(headings.map((heading) => heading.id)).toEqual(expectedIds);

        const updatedLine = screen.getByText('Last updated: October 23, 2025');
        expect(updatedLine.closest('header')).toBeTruthy();
        expect(contentCard.contains(updatedLine)).toBe(false);

        const paragraphsAndLists = Array.from(contentCard.querySelectorAll('p, ol'));
        expect(paragraphsAndLists.length).toBeGreaterThan(0);
        expect(new Set(paragraphsAndLists.map((block) => block.className)).size).toBe(1);

        const expectedContent = normalized(termsConfig.blocks.slice(1).map(textOf).join(' '));
        expect(normalized(contentCard.textContent)).toBe(expectedContent);
    });

    it('omits the navigation when a page has fewer than three headings', () => {
        const page = {
            title: 'Short page',
            blocks: [
                { type: 'heading', children: ['First heading'] },
                { type: 'paragraph', children: ['First section.'] },
                { type: 'heading', children: ['Second heading'] },
                { type: 'paragraph', children: ['Second section.'] },
            ],
        };

        render(<StaticPage page={page} />);

        expect(screen.queryByRole('navigation', { name: 'On this page' })).toBeNull();
    });
});
