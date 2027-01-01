// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';

const cover = { title: 'Cover', data: 'https://media.example/cover.gif' };
const hires = { type: 'hires', data: 'https://media.example/original.gif' };
const dialogMethods = Object.fromEntries(['showModal', 'close'].map((name) => [
    name, Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
]));

beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.removeAttribute('style');
    document.documentElement.removeAttribute('style');
    for (const [name, descriptor] of Object.entries(dialogMethods)) {
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
        else delete HTMLDialogElement.prototype[name];
    }
});

function mockDialog(onShow = () => {}, onClose = () => {}) {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function () {
        this.setAttribute('open', '');
        onShow();
    } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function () {
        this.removeAttribute('open');
        onClose();
        this.dispatchEvent(new Event('close'));
    } });
}

function renderArt(loaded = true) {
    const view = render(<Stage tis={{ images: [cover, hires] }} />);
    const image = view.getByAltText('Cover');
    if (loaded) fireEvent.load(image);
    return { view, image };
}

function openArt() {
    const result = renderArt();
    fireEvent.click(result.image);
    return { ...result, dialog: result.view.getByRole('dialog') };
}

describe('artwork ordinary close focus', () => {
    it('repairs only synchronous native close movement before returning', () => {
        let scrollY = 278;
        vi.spyOn(window, 'scrollY', 'get').mockImplementation(() => scrollY);
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(7);
        const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(({ top }) => { scrollY = top; });
        mockDialog(() => {}, () => { scrollY = 900; });
        const { view, image } = openArt();
        const focus = vi.spyOn(image, 'focus');
        fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(scrollY).toBe(278);
        expect(scroll).toHaveBeenLastCalledWith({ left: 7, top: 278, behavior: 'instant' });
        expect(document.activeElement).toBe(image);
    });

    it('returns focus without writing scroll when the browser leaves it alone', () => {
        mockDialog();
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
        const { view, image } = openArt();
        const focus = vi.spyOn(image, 'focus');
        fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        expect(window.scrollTo).not.toHaveBeenCalled();
    });
});

describe('artwork original recovery and outside clicks', () => {
    it('falls back from a failed larger original and updates the download link', () => {
        mockDialog();
        const { view, dialog } = openArt();
        const original = within(dialog).getByRole('img');
        fireEvent.error(original);
        expect(within(dialog).getByRole('img').getAttribute('src')).toBe(cover.data);
        expect(within(dialog).getByRole('link').getAttribute('href')).toBe(cover.data);
        fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        fireEvent.click(view.getByAltText('Cover'));
        expect(within(view.getByRole('dialog')).getByRole('img').getAttribute('src')).toBe(cover.data);
    });

    it('closes on the empty toolbar space while the original link remains usable', () => {
        mockDialog();
        const { view, dialog } = openArt();
        const link = within(dialog).getByRole('link');
        link.addEventListener('click', (event) => event.preventDefault());
        fireEvent.click(link);
        expect(dialog.open).toBe(true);
        fireEvent.click(link.parentElement);
        expect(view.queryByRole('dialog')).toBeNull();
    });
});

describe('artwork available during progressive loading', () => {
    it.each(['image', 'button', 'Enter', ' '])('opens using %s before a load event and removes controls on failure', (action) => {
        mockDialog();
        const { view, image } = renderArt(false);
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        expect(image.getAttribute('role')).toBe('button');
        if (action === 'image') fireEvent.click(image);
        else if (action === 'button') fireEvent.click(view.container.querySelector('button'));
        else fireEvent.keyDown(image, { key: action });
        expect(view.getByRole('dialog')).toBeTruthy();
        fireEvent.error(image);
        expect(view.queryByRole('dialog')).toBeNull();
        expect(view.queryByRole('button', { name: 'View artwork fullscreen' })).toBeNull();
        expect(view.queryByAltText('Cover')).toBeNull();
    });
});

function mockGeometry(width, height, cap) {
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(height);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(802);
    const originalStyle = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
        const style = originalStyle(element);
        if (element instanceof HTMLImageElement) Object.defineProperty(style, 'maxHeight', { value: cap });
        return style;
    });
    const observers = [];
    vi.stubGlobal('ResizeObserver', class {
        constructor(callback) { this.callback = callback; observers.push(this); }
        observe() {}
        disconnect() {}
    });
    return observers;
}

describe('artwork control bounds', () => {
    it.each([['none', 802], ['720px', 514.2857142857143]])('fits the control frame to tall art with height %s', (cap, expected) => {
        mockDialog();
        mockGeometry(500, 700, cap);
        const { view, image } = renderArt();
        const frame = image.parentElement;
        expect(frame.querySelector('button')).toBe(view.container.querySelector('button'));
        expect(parseFloat(frame.style.width)).toBeCloseTo(expected);
        expect(frame.parentElement.className).toContain('artwork');
        fireEvent.click(frame.parentElement);
        expect(view.queryByRole('dialog')).toBeNull();
        fireEvent.click(image);
        expect(view.getByRole('dialog')).toBeTruthy();
    });
});


describe('artwork sizing updates', () => {
    it('centres the default canvas of an SVG without an intrinsic ratio', () => {
        mockDialog();
        mockGeometry(300, 150, 'none');
        vi.spyOn(HTMLImageElement.prototype, 'clientHeight', 'get').mockReturnValue(150);
        vi.spyOn(HTMLImageElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 150, height: 150 });
        const { image } = renderArt();
        expect(image.parentElement.style.width).toBe('300px');
        expect(image.parentElement.style.height).toBe('150px');
        vi.spyOn(HTMLImageElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
        fireEvent(window, new Event('resize'));
        expect(image.parentElement.style.width).toBe('300px');
    });

    it('responds to a narrower card without waiting for another load', () => {
        mockDialog();
        const observers = mockGeometry(500, 700, '720px');
        const { image } = renderArt();
        expect(parseFloat(image.parentElement.style.width)).toBeCloseTo(514.285714);
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(306);
        act(() => observers.at(-1).callback());
        expect(image.parentElement.style.width).toBe('306px');
        expect(observers.length).toBeGreaterThan(0);
    });
});
