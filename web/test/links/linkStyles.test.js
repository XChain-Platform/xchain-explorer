// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Keeps the look of text links in links.css alone.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSourceEntries } from '../../tools/style-lint.mjs';

const sourceRoot = resolve(process.cwd(), 'web/src');
// The menus and the search suggestions keep their own look.
const MENUS = /^web\/src\/(?:shell\/(?:topMenu|phoneTaskMenu|searchSuggest)|parts\/morePanel)\.module\.css$/;
// The footer and the chain pills are no text links and keep their own look.
const EXCEPTIONS = {
    'web/src/shell/footer.module.css': [/^\.bottomBar a:hover$/],
    'web/src/parts/landing/chainSplit.module.css': [/^\.pill\.link:hover$/],
};
const LINK_LOOK = /color:\s*var\(--xc-link\)|text-decoration[\w-]*:(?!\s*(?:none|inherit)\b)|text-underline-offset/;
const styleFiles = readSourceEntries(sourceRoot).filter(({ path }) => path.endsWith('.css'));

function linkLooks(entries) {
    return entries
        .filter(({ path }) => path !== 'web/src/links.css' && !MENUS.test(path))
        .flatMap(({ path, text }) => {
            let rule = '';
            return text.split('\n').flatMap((line, index) => {
                if (line.includes('{')) rule = line.slice(0, line.indexOf('{')).trim();
                if (!LINK_LOOK.test(line) || EXCEPTIONS[path]?.some((name) => name.test(rule))) return [];
                return [{ path, line: index + 1, text: line.trim() }];
            });
        });
}

describe('the one look of text links', () => {
    it('stands in links.css and nowhere else', () => {
        expect(styleFiles.some(({ path }) => path === 'web/src/links.css')).toBe(true);
        expect(linkLooks(styleFiles)).toEqual([]);
    });

    it.each([
        '.name a { color: var(--xc-link); }',
        '.name a:hover { text-decoration: underline; }',
        '.name a { text-decoration-thickness: 3px; }',
    ])('reports a page with its own look: %s', (text) => {
        expect(linkLooks([{ path: 'web/src/pages/new/new.module.css', text }])).toHaveLength(1);
    });

    it.each(Object.keys(EXCEPTIONS))('excepts one named rule of %s and no other', (path) => {
        expect(linkLooks([{ path, text: '.name a { color: var(--xc-link); }' }])).toHaveLength(1);
        expect(linkLooks([{ path, text: '.name a {\n    text-decoration: underline;\n}' }])).toHaveLength(1);
    });

    it('gives a visited link no look of its own', () => {
        expect(styleFiles.filter(({ text }) => text.includes(':visited'))).toEqual([]);
    });

    it('loads after the wallet tokens and wins without force', () => {
        const main = readFileSync(resolve(sourceRoot, 'main.jsx'), 'utf8');
        expect(main.indexOf("'./links.css'")).toBeGreaterThan(main.indexOf('ui/tokens.css'));
        expect(readFileSync(resolve(sourceRoot, 'links.css'), 'utf8')).not.toContain('!important');
    });
});
