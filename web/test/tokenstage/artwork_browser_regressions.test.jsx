// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';

const cover = { title: 'Cover', data: 'https://media.example/cover.gif' };
const methods = Object.fromEntries(['showModal', 'close'].map((name) => [
    name, Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
]));
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../src/pages/token/stage.module.css'), 'utf8');

beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function () {
        this.setAttribute('open', '');
    } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function () {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
    } });
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    document.body.removeAttribute('style');
    document.documentElement.removeAttribute('style');
    for (const [name, descriptor] of Object.entries(methods)) {
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
        else delete HTMLDialogElement.prototype[name];
    }
});

function renderArt() {
    const view = render(<Stage tis={{ images: [cover] }} />);
    return { view, image: view.getByAltText('Cover') };
}

function geometry(width, height, areaWidth = 604.6667, ratioLess = false) {
    let available = areaWidth;
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(height);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () {
        return Math.round(this instanceof HTMLImageElement ? parseFloat(this.style.width) || available : available);
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function () {
        return this instanceof HTMLImageElement ? Math.round(ratioLess ? 150 : available * height / width) : 836;
    });
    vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
        const w = parseFloat(this.style.width) || available;
        return { left: 0, top: 0, width: w, height: ratioLess ? 150 : w * height / width };
    });
    return (value) => { available = value; fireEvent(window, new Event('resize')); };
}

describe('artwork route scroll ownership', () => {
    it('leaves navigation scroll untouched without a page lock', () => {
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
        const { view, image } = renderArt();
        fireEvent.click(image);
        expect(document.body.style.position).toBe('');
        expect(document.documentElement.style.overflow).toBe('');
        view.unmount();
        expect(document.body.style.position).toBe('');
        expect(document.documentElement.style.overflow).toBe('');
        expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('queues no scroll restoration when Escape is immediately followed by navigation', () => {
        const { view, image } = renderArt();
        fireEvent.click(image);
        fireEvent(view.getByRole('dialog'), new Event('cancel', { cancelable: true }));
        view.unmount();
        expect(window.scrollTo).not.toHaveBeenCalled();
    });
});

describe('tall artwork fractional layout', () => {
    it.each([2000, 4000])('fills the card for 400 by %i art through resizing', (height) => {
        const resize = geometry(400, height);
        const { image } = renderArt();
        fireEvent.load(image);
        expect(image.parentElement.style.width).toBe('605px');
        resize(698.6667);
        expect(image.parentElement.style.width).toBe('699px');
        resize(765.3333);
        expect(image.parentElement.style.width).toBe('765px');
        resize(802);
        expect(image.parentElement.style.width).toBe('802px');
        expect(image.parentElement.style.height).toBe(`${802 * height / 400}px`);
    });
});

describe('artwork default SVG canvas', () => {
    it.each([300, 802, 0])('centres a ratio-less canvas with reported natural width %i and fits its controls', (width) => {
        geometry(width, width ? 150 : 0, 802, true);
        const { image } = renderArt();
        fireEvent.load(image);
        expect(image.parentElement.style.width).toBe('300px');
        expect(image.parentElement.style.height).toBe('150px');
        expect(image.style.width).toBe('100%');
        expect(image.style.height).toBe('100%');
        expect(image.parentElement.querySelector('button')).toBeTruthy();
    });

    it.each([300, 802, 0])('fits a fullscreen canvas with natural width %i without closing on its picture', (width) => {
        geometry(width, width ? 150 : 0, 1416, true);
        const { view, image } = renderArt();
        fireEvent.load(image);
        fireEvent.click(image);
        const dialog = view.getByRole('dialog');
        const original = within(dialog).getByRole('img');
        fireEvent.load(original);
        expect(original.style.width).toBe('300px');
        expect(original.style.height).toBe('150px');
        fireEvent.click(original, { clientX: 10, clientY: 10 });
        expect(dialog.open).toBe(true);
        fireEvent.click(original.parentElement);
        expect(view.queryByRole('dialog')).toBeNull();
    });
});

describe('artwork pending surfaces', () => {
    it('opens from the pending grey frame while sized outer margins remain inert', () => {
        const { view, image } = renderArt();
        fireEvent.click(image.parentElement);
        expect(view.getByRole('dialog')).toBeTruthy();
        fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        fireEvent.click(image.parentElement.parentElement);
        expect(view.queryByRole('dialog')).toBeNull();
    });

    it('leaves unknown-size fullscreen space available to dismiss the view', () => {
        const { view, image } = renderArt();
        fireEvent.click(image);
        const original = within(view.getByRole('dialog')).getByRole('img');
        expect(original.style.width).toBe('auto');
        expect(original.style.height).toBe('auto');
        expect(original.style.pointerEvents).toBe('none');
        fireEvent.click(original.parentElement);
        expect(view.queryByRole('dialog')).toBeNull();
    });

    it('puts the partial loading status at the top left and reserves button space', () => {
        vi.useFakeTimers();
        const { view, image } = renderArt();
        Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 1120 } });
        act(() => vi.advanceTimersByTime(200));
        expect(view.getByRole('status').getAttribute('data-compact')).toBe('true');
        const compact = css.match(/\.artworkLoading\[data-compact='true'\]\s*\{([^}]+)\}/)[1];
        expect(compact).toContain('inset: min(var(--xc-space-2), 5%) auto auto min(var(--xc-space-2), 5%);');
        expect(compact).toContain('max-width: calc(100% - var(--xc-space-6) - var(--xc-space-1) - var(--xc-space-2) * 2);');
    });
});
