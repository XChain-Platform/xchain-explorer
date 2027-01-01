// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../src/pages/token/stage.module.css'), 'utf8');
const cover = { title: 'Cover', data: '/files/cover.gif' };
const methods = Object.fromEntries(['showModal', 'close'].map((name) => [
    name, Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
]));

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
    vi.unstubAllGlobals();
    document.body.removeAttribute('style');
    document.documentElement.removeAttribute('style');
    for (const [name, descriptor] of Object.entries(methods)) {
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
        else delete HTMLDialogElement.prototype[name];
    }
});

function artwork(tis = { images: [cover] }) {
    return <Stage tis={tis} isFilePath={() => true} />;
}

function openArt() {
    const view = render(artwork());
    const image = view.getByAltText('Cover');
    fireEvent.click(image);
    return { view, image, dialog: view.getByRole('dialog') };
}

function observePage() {
    document.body.style.cssText = 'padding-right: 3px; position: relative; overflow: auto;';
    document.documentElement.style.cssText = 'overflow: auto !important; scroll-behavior: smooth;';
    const observer = new MutationObserver(() => {});
    for (const element of [document.body, document.documentElement]) {
        observer.observe(element, { attributes: true, attributeFilter: ['style'] });
    }
    return observer;
}

describe('artwork leaves page scroll ownership alone', () => {
    it.each(['unmount', 'error', 'new data', 'close'])('never mutates page styles or scroll through %s', (exit) => {
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(120);
        const observer = observePage();
        try {
            const { view, image, dialog } = openArt();
            const focus = vi.spyOn(image, 'focus');
            expect(observer.takeRecords()).toEqual([]);
            fireEvent.wheel(dialog, { deltaY: 200 });
            expect(observer.takeRecords()).toEqual([]);
            expect(focus).not.toHaveBeenCalled();
            if (exit === 'unmount') view.unmount();
            else if (exit === 'error') fireEvent.error(image);
            else if (exit === 'new data') view.rerender(artwork({ images: [{ ...cover, data: '/files/new.gif' }] }));
            else fireEvent.click(within(dialog).getByRole('button'));
            expect(observer.takeRecords()).toEqual([]);
            expect(window.scrollTo).not.toHaveBeenCalled();
            if (exit !== 'close') expect(focus).not.toHaveBeenCalled();
        } finally {
            observer.disconnect();
        }
    });
});

describe('artwork wheel and touch scroll isolation', () => {
    it('prevents wheel and single-touch scrolling on the dialog and its image', () => {
        const { dialog } = openArt();
        for (const target of [dialog, within(dialog).getByRole('img')]) {
            expect(fireEvent.wheel(target, { deltaY: 100, cancelable: true })).toBe(false);
            expect(fireEvent.touchMove(target, { touches: [{ identifier: 1 }], cancelable: true })).toBe(false);
        }
    });

    it('keeps wheel zoom and multitouch pinch zoom available', () => {
        const { dialog } = openArt();
        expect(fireEvent.wheel(dialog, { deltaY: 100, ctrlKey: true, cancelable: true })).toBe(true);
        expect(fireEvent.touchMove(dialog, { touches: [{ identifier: 1 }, { identifier: 2 }], cancelable: true })).toBe(true);
    });

    it.each([1.01, 2])('allows single-touch panning at viewport scale %s and blocks scrolling again at scale 1', (scale) => {
        const viewport = { scale: 1 };
        vi.stubGlobal('visualViewport', viewport);
        const { dialog } = openArt();
        const target = within(dialog).getByRole('img');
        expect(fireEvent.touchMove(target, { touches: [{}], cancelable: true })).toBe(false);
        viewport.scale = scale;
        expect(fireEvent.touchMove(target, { touches: [{}], cancelable: true })).toBe(true);
        viewport.scale = 1;
        expect(fireEvent.touchMove(target, { touches: [{}], cancelable: true })).toBe(false);
    });

    it('leaves zoomed panning to the browser and holds the page behind on touch screens only', () => {
        const dialog = css.match(/\.artworkDialog\s*\{([^}]+)\}/)[1];
        expect(dialog).toMatch(/overflow: hidden/);
        expect(dialog).not.toMatch(/overscroll-behavior|touch-action/);
        expect(css.match(/:root:has\(\.artworkDialog\[open\]\)/g)).toHaveLength(1);
        expect(css).toMatch(/@media \(pointer: coarse\)\s*\{\s*:root:has\(\.artworkDialog\[open\]\)\s*\{\s*overflow: hidden;\s*\}\s*\}/);
    });

    it('removes native input listeners on unmount', () => {
        const { view, dialog } = openArt();
        expect(fireEvent.wheel(dialog, { deltaY: 100, cancelable: true })).toBe(false);
        view.unmount();
        expect(fireEvent.wheel(dialog, { deltaY: 100, cancelable: true })).toBe(true);
        expect(fireEvent.touchMove(dialog, { touches: [{}], cancelable: true })).toBe(true);
        expect(fireEvent.keyDown(dialog, { key: 'PageDown', cancelable: true })).toBe(true);
    });
});

describe('artwork keyboard scroll isolation', () => {
    it.each(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '])(
        'prevents %s with focus outside the dialog while open', (key) => {
            openArt();
            document.body.focus();
            expect(document.activeElement).toBe(document.body);
            expect(fireEvent.keyDown(document.activeElement, { key, cancelable: true })).toBe(false);
        },
    );

    it.each(['metaKey', 'ctrlKey', 'altKey'])('preserves scrolling-key shortcuts using %s', (modifier) => {
        const { dialog } = openArt();
        for (const target of [within(dialog).getByRole('img'), document.body]) {
            for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']) {
                expect(fireEvent.keyDown(target, { key, [modifier]: true, cancelable: true })).toBe(true);
            }
        }
    });

    it.each(['close', 'error', 'new data', 'unmount'])('removes global keyboard handling on %s', (exit) => {
        expect(fireEvent.keyDown(document.body, { key: ' ', cancelable: true })).toBe(true);
        const { view, image, dialog } = openArt();
        expect(fireEvent.keyDown(window, { key: 'PageDown', cancelable: true })).toBe(false);
        expect(fireEvent.keyDown(document, { key: ' ', cancelable: true })).toBe(false);
        if (exit === 'close') fireEvent.click(within(dialog).getByRole('button'));
        else if (exit === 'error') fireEvent.error(image);
        else if (exit === 'new data') view.rerender(artwork({ images: [{ ...cover, data: '/files/new.gif' }] }));
        else view.unmount();
        for (const target of [window, document, document.body, dialog]) {
            expect(fireEvent.keyDown(target, { key: ' ', cancelable: true })).toBe(true);
        }
        if (exit !== 'unmount' && exit !== 'error') {
            fireEvent.click(view.getByAltText('Cover'));
            expect(fireEvent.keyDown(document.body, { key: ' ', cancelable: true })).toBe(false);
        }
    });

    it.each(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '])(
        'prevents %s from scrolling the page', (key) => {
            const { dialog } = openArt();
            expect(fireEvent.keyDown(within(dialog).getByRole('img'), { key, cancelable: true })).toBe(false);
        },
    );

    it.each([false, true])('prevents Space from scrolling with focus on the link, Shift %s', (shiftKey) => {
        const { dialog } = openArt();
        const link = within(dialog).getByRole('link');
        expect(fireEvent.keyDown(link, { key: ' ', shiftKey, cancelable: true })).toBe(false);
        expect(fireEvent.keyDown(link, { key: 'Enter', shiftKey, cancelable: true })).toBe(true);
    });

    it('preserves Space and Enter activation on buttons, Tab, Enter and zoom shortcuts', () => {
        const { dialog } = openArt();
        for (const key of [' ', 'Enter']) {
            expect(fireEvent.keyDown(within(dialog).getByRole('button'), { key, cancelable: true })).toBe(true);
        }
        for (const key of ['Tab', 'Enter', '+', '-']) {
            expect(fireEvent.keyDown(dialog, { key, ctrlKey: key === '+', cancelable: true })).toBe(true);
        }
    });
});

describe('artwork touch click coordinates', () => {
    it.each([3, 10, 383, 390])('closes a click at x=%i outside the picture even when targeted at it', (clientX) => {
        const { view, dialog } = openArt();
        const original = within(dialog).getByRole('img');
        vi.spyOn(original, 'getBoundingClientRect').mockReturnValue({ left: 13, top: 100, width: 367, height: 500 });
        fireEvent.click(original, { clientX, clientY: 200 });
        expect(view.queryByRole('dialog')).toBeNull();
    });

    it.each([[100, 99], [100, 601]])('closes a click above or below the picture at %i,%i', (clientX, clientY) => {
        const { view, dialog } = openArt();
        const original = within(dialog).getByRole('img');
        vi.spyOn(original, 'getBoundingClientRect').mockReturnValue({ left: 13, top: 100, width: 367, height: 500 });
        fireEvent.click(original, { clientX, clientY });
        expect(view.queryByRole('dialog')).toBeNull();
    });

    it('keeps a click inside the image open', () => {
        const { dialog } = openArt();
        const original = within(dialog).getByRole('img');
        vi.spyOn(original, 'getBoundingClientRect').mockReturnValue({ left: 13, top: 100, width: 367, height: 500 });
        fireEvent.click(original, { clientX: 14, clientY: 200 });
        expect(dialog.open).toBe(true);
    });
});
