// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EllipsisText } from '../../src/parts/EllipsisText.jsx';

let width;
let contentWidth;
let resized;
let observer;
let fonts;
let fontsReady;
const originalFonts = Object.getOwnPropertyDescriptor(document, 'fonts');

beforeEach(() => {
    width = 100;
    contentWidth = 80;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => contentWidth);
    observer = { observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal('ResizeObserver', class {
        constructor(callback) { resized = callback; return observer; }
    });
    fonts = new EventTarget();
    fonts.ready = new Promise((resolve) => { fontsReady = resolve; });
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (originalFonts) Object.defineProperty(document, 'fonts', originalFonts);
    else Reflect.deleteProperty(document, 'fonts');
});

describe('EllipsisText', () => {
    it.each(['ltr', 'rtl'].flatMap((direction) => (
        ['Short value', 'قصير', 'x'.repeat(200), 'ش'.repeat(200)]
            .map((value) => [direction, value])
    )))('uses text direction while preserving parent alignment in %s: %s', (direction, value) => {
        const view = render(<div dir={direction}><EllipsisText>{value}</EllipsisText></div>);
        const element = view.getByTitle(value);
        expect(element.getAttribute('dir')).toBe('auto');
        expect(element.textContent).toBe(value);
        const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../src/parts/dataTable.module.css'), 'utf8');
        expect(css).toMatch(/\.ellipsis\s*\{[^}]*text-align:\s*-webkit-match-parent;\s*text-align:\s*match-parent;/u);
    });

    it.each(['Short value', 'x'.repeat(200), 'ش'.repeat(200)])(
        'keeps complete text without adding a tab stop when it fits: %s', (value) => {
            const view = render(<EllipsisText>{value}</EllipsisText>);
            const element = view.getByTitle(value);
            expect(element.textContent).toBe(value);
            expect(element.hasAttribute('tabindex')).toBe(false);
            element.focus();
            expect(document.activeElement).not.toBe(element);
        },
    );

    it('adds and removes a stop as the container resizes', () => {
        const view = render(<EllipsisText>Long name</EllipsisText>);
        const element = view.getByTitle('Long name');
        expect(observer.observe).toHaveBeenCalledWith(element);
        expect(element.tabIndex).toBe(-1);
        act(() => { width = 50; resized(); });
        expect(element.tabIndex).toBe(0);
        element.focus();
        expect(document.activeElement).toBe(element);
        act(() => { width = 120; resized(); });
        expect(element.hasAttribute('tabindex')).toBe(false);
        view.unmount();
        expect(observer.disconnect).toHaveBeenCalledOnce();
    });

    it('remeasures after font readiness and subsequent font loads', async () => {
        const view = render(<EllipsisText>Font metrics</EllipsisText>);
        const element = view.getByTitle('Font metrics');
        expect(element.tabIndex).toBe(-1);
        await act(async () => { contentWidth = 150; fontsReady(); await fonts.ready; });
        expect(element.tabIndex).toBe(0);
        act(() => { contentWidth = 75; fonts.dispatchEvent(new Event('loadingdone')); });
        expect(element.hasAttribute('tabindex')).toBe(false);
    });

    it('remeasures replaced text and window resizes without ResizeObserver', () => {
        vi.stubGlobal('ResizeObserver', undefined);
        const view = render(<EllipsisText>Short</EllipsisText>);
        contentWidth = 200;
        view.rerender(<EllipsisText>Long replacement</EllipsisText>);
        const element = view.getByTitle('Long replacement');
        expect(element.tabIndex).toBe(0);
        act(() => { width = 300; window.dispatchEvent(new Event('resize')); });
        expect(element.hasAttribute('tabindex')).toBe(false);
    });

    it('measures the unwrapped text while focused', () => {
        contentWidth = 150;
        const view = render(<EllipsisText>Long name</EllipsisText>);
        const element = view.getByTitle('Long name');
        element.focus();
        element.style.whiteSpace = 'normal';
        vi.spyOn(element, 'scrollWidth', 'get').mockImplementation(() => (
            element.style.whiteSpace === 'nowrap' ? 150 : 90
        ));
        act(() => { resized(); });
        expect(element.tabIndex).toBe(0);
        expect(element.style.whiteSpace).toBe('normal');
    });

    it.each([null, undefined, ''])('renders no element for an empty value: %s', (value) => {
        const view = render(<EllipsisText as="h3">{value}</EllipsisText>);
        expect(view.container.childElementCount).toBe(0);
    });

    it('preserves native link navigation and the full target', () => {
        const href = 'https://example.com/' + 'x'.repeat(200);
        const view = render(<EllipsisText as="a" href={href}>{href}</EllipsisText>);
        const link = view.getByRole('link', { name: href });
        expect(link.getAttribute('href')).toBe(href);
        expect(link.tabIndex).toBe(0);
        expect(link.hasAttribute('tabindex')).toBe(false);
        act(() => { width = 50; resized(); });
        expect(link.getAttribute('tabindex')).toBe('0');
        expect(view.container.querySelectorAll('a')).toHaveLength(1);
    });

    it('shares table ellipsis rules and constrains its logical width', () => {
        const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../src/parts/dataTable.module.css'), 'utf8');
        expect(css).toMatch(/\.ellipsis\s*\{[^}]*display:\s*block;[^}]*min-inline-size:\s*0;[^}]*max-inline-size:\s*100%;/u);
        expect(css).toMatch(/\.ellipsis,\s*\.fixed th,\s*\.fixed td\s*\{[^}]*overflow:\s*hidden;[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap;/u);
        expect(css).toMatch(/\.ellipsis:focus-visible\s*\{[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/u);
    });
});
