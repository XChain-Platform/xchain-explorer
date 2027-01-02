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
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Router } from '../../../src/shell/Router.jsx';
import { StaticPage } from '../../../src/templates/StaticPage.jsx';
import { configs } from '../../../src/templates/static/others.js';

const STATIC_PAGE_CONFIGS = configs.filter(({ path }) => !['about', 'api'].includes(path));

function normalized(value) {
    return value.replace(/\s+/g, ' ').trim();
}

function sourceText(path) {
    const source = readFileSync(resolve(process.cwd(), `src/content/html/${path}.html`), 'utf8');
    const document = new DOMParser().parseFromString(source, 'text/html');
    return normalized(document.querySelector('.container').textContent);
}

function textOf(node) {
    if (typeof node === 'string') return node;
    if (!node || typeof node !== 'object') return '';
    if (node.items) return node.items.map(textOf).join(' ');
    return (node.children ?? []).map(textOf).join('');
}

afterEach(() => {
    cleanup();
    document.head.querySelector('link[href="/css/swagger-ui.css"]')?.remove();
    document.head.querySelector('script[src="/js/swagger-ui-bundle.js"]')?.remove();
    document.head.querySelector('script[src="/js/swagger-ui-standalone-preset.js"]')?.remove();
    delete window.SwaggerUIBundle;
    delete window.SwaggerUIStandalonePreset;
    delete window.ui;
});

describe('other static pages', () => {
    it.each(configs)('renders the $path source text from converted blocks', (page) => {
        const { container } = render(<StaticPage page={page} />);

        const [firstBlock, ...remainingBlocks] = page.blocks;
        const updatedText = firstBlock?.type === 'paragraph'
            && normalized(textOf(firstBlock)).startsWith('Last updated:')
            ? normalized(textOf(firstBlock))
            : '';
        const contentBlocks = updatedText ? remainingBlocks : page.blocks;
        const contentCard = container.querySelector('main section');
        const contentText = normalized(contentCard.textContent);

        expect(contentText).toBe(normalized(contentBlocks.map(textOf).join(' ')));
        expect(normalized(`${page.title} ${updatedText} ${contentText}`)).toBe(sourceText(page.path));

        if (updatedText) {
            const updatedLine = screen.getByText(updatedText);
            expect(updatedLine.closest('header')).toBeTruthy();
            expect(contentCard.contains(updatedLine)).toBe(false);
        } else {
            expect(screen.queryByText(/^Last updated:/)).toBeNull();
        }

        const headingBlocks = page.blocks.filter((block) => block.type === 'heading');
        const navigation = screen.queryByRole('navigation', { name: 'On this page' });
        if (headingBlocks.length >= 3) {
            expect(navigation).toBeTruthy();
            expect(within(navigation).getByText('On this page')).toBeTruthy();
            expect(within(navigation).getAllByRole('link').map((link) => link.textContent))
                .toEqual(headingBlocks.map((heading) => normalized(textOf(heading))));
        } else {
            expect(navigation).toBeNull();
        }
    });

    it.each(STATIC_PAGE_CONFIGS)('renders the $path title once in the page header', (page) => {
        const { container } = render(<StaticPage page={page} />);

        const headings = container.querySelectorAll('h1');
        expect(headings).toHaveLength(1);
        expect(headings[0].textContent).toBe(page.title);
        expect(headings[0].closest('header')).toBeTruthy();
    });

    it.each([
        ['swagger-ui-bundle.js', 'js'],
        ['swagger-ui-standalone-preset.js', 'js'],
        ['swagger-ui.css', 'css'],
    ])('copies %s byte for byte into the public assets', (name, type) => {
        expect(readFileSync(resolve(process.cwd(), `web/public/${type}/${name}`)))
            .toEqual(readFileSync(resolve(process.cwd(), `src/content/${type}/${name}`)));
    }, 30000);

    it('mounts the API card and requests its same-origin assets', async () => {
        window.history.replaceState(null, '', '/api');
        render(<Router config={{ defaultNetwork: 'testnet', legacyBase: '/legacy' }} />);

        await screen.findByRole('heading', {
            name: 'The API behind the XChain SDK and the XChain wallet.',
        });
        const headings = document.querySelectorAll('main h1');
        expect(headings).toHaveLength(1);
        expect(headings[0].textContent).toBe(
            'The API behind the XChain SDK and the XChain wallet.',
        );
        expect(headings[0].closest('header')).toBeTruthy();
        expect(screen.queryByRole('heading', { name: 'XChain Platform APIs' })).toBeNull();
        expect(document.getElementById('swagger-ui')).toBeTruthy();

        // The page adds both in an effect, a moment after the heading is shown.
        let bundle;
        await waitFor(() => {
            expect(document.head.querySelector('link[href="/css/swagger-ui.css"]')).toBeTruthy();
            bundle = document.head.querySelector('script[src="/js/swagger-ui-bundle.js"]');
            expect(bundle).toBeTruthy();
        });
        const destroy = vi.fn();
        window.SwaggerUIBundle = Object.assign(vi.fn(() => ({ destroy })), {
            presets: { apis: 'apis-preset' },
            plugins: { DownloadUrl: 'download-plugin' },
        });
        bundle.dispatchEvent(new Event('load'));

        let standalone;
        await waitFor(() => {
            standalone = document.head.querySelector(
                'script[src="/js/swagger-ui-standalone-preset.js"]',
            );
            expect(standalone).toBeTruthy();
        });

        window.SwaggerUIStandalonePreset = 'standalone-preset';
        standalone.dispatchEvent(new Event('load'));

        await waitFor(() => {
            expect(window.SwaggerUIBundle).toHaveBeenCalledWith(expect.objectContaining({
                spec: { paths: {} },
                dom_id: '#swagger-ui',
                presets: ['apis-preset', 'standalone-preset'],
                plugins: ['download-plugin'],
            }));
        });
    });
});
