// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';
import { OverviewTab } from '../../src/pages/token/OverviewTab.jsx';
import { FRAME_SANDBOX } from '../../src/tis/sandboxDoc.js';

const testDir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(testDir, '../../src/pages/token/stage.module.css'), 'utf8');
const overviewCss = readFileSync(join(testDir, '../../src/pages/token/overview.module.css'), 'utf8');
const cover = { title: 'Cover', data: 'https://media.example/cover.gif' };
const large = { type: 'large', data: 'https://media.example/large.gif' };
const hires = { type: 'hires', data: 'https://media.example/original.gif' };
const rule = (selector) => css.slice(css.indexOf(selector)).match(/^[^{]+\{([^}]+)\}/)?.[1];

const dialogMethods = Object.fromEntries(['showModal', 'close'].map((name) => [
    name, Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
]));

beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    for (const [name, descriptor] of Object.entries(dialogMethods)) {
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
        else delete HTMLDialogElement.prototype[name];
    }
});

function mockDialog() {
    // jsdom has no modal top layer; exercise the native lifecycle through a small stand-in.
    const show = vi.fn(function () { this.setAttribute('open', ''); });
    const close = vi.fn(function () {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: show });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
    return { show, close };
}

function renderArt(images = [cover]) {
    const view = render(<Stage tis={{ images }} />);
    const image = view.getByAltText('Cover');
    return { view, image };
}

function loadedArt(images) {
    const result = renderArt(images);
    fireEvent.load(result.image);
    return result;
}

describe('token artwork in the existing overview', () => {
    it('keeps the overview heading, count, cards, order and existing column rules', () => {
        const view = render(<OverviewTab tis={{ images: [cover], files: [{ name: 'note.txt' }] }} />);
        expect(view.getByText('Creator overview')).toBeTruthy();
        expect(view.getByText('1 file')).toBeTruthy();
        const card = view.getByRole('heading', { name: 'Published media' }).closest('section');
        expect(within(card.nextElementSibling).getByRole('heading', { name: 'Published information' })).toBeTruthy();
        expect(overviewCss).toContain('grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);');
        expect(overviewCss).toMatch(/@media \(max-width: 720px\)[\s\S]*grid-template-columns: minmax\(0, 1fr\);/);
        expect(card.querySelector('[class*="p-stage-frame"]')).toBeNull();
    });

    it('declares full-width contained artwork outside the ratio frame', () => {
        const { image } = renderArt();
        expect(image.className).toContain('artworkImage');
        expect(image.closest('[class*="p-stage-frame"]')).toBeNull();
        expect(rule('.artworkImage {')).toMatch(/width: 100%;/);
        expect(rule('.artworkImage {')).toMatch(/height: auto;/);
        expect(rule('.artworkImage {')).toMatch(/object-fit: contain;/);
        expect(rule('.artwork {')).toMatch(/justify-content: center;/);
        expect(rule('.artworkImage {')).not.toMatch(/aspect-ratio/);
    });

    it('declares one uncapped image height property and centered containment', () => {
        expect(css.match(/--token-art-max-height:\s*none/g)).toHaveLength(1);
        expect(rule('.artworkImage {')).toContain('max-height: var(--token-art-max-height);');
        expect(rule('.artworkImage {')).toContain('object-position: center;');
    });

});

describe('token artwork loading', () => {
    it('declares a loading height and keeps both controls available during loading', () => {
        mockDialog();
        const { view, image } = renderArt();
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        expect(rule(".artwork[data-loading='true']")).toContain('min-height: 12rem;');
        expect(view.getAllByRole('button', { name: 'View artwork fullscreen' })).toHaveLength(2);
        fireEvent.load(image);
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('false');
        expect(view.getAllByRole('button', { name: 'View artwork fullscreen' })).toHaveLength(2);
    });

    it('removes the image and both fullscreen controls on an image failure', () => {
        const { view, image } = loadedArt();
        fireEvent.error(image);
        expect(view.queryByAltText('Cover')).toBeNull();
        expect(view.queryByRole('button', { name: 'View artwork fullscreen' })).toBeNull();
        expect(view.container.querySelector('dialog')).toBeNull();
        expect(view.getByText('Cover', { selector: 'p' })).toBeTruthy();
    });

    it('replaces the displayed image and marks it busy when its URL changes', () => {
        mockDialog();
        const { view, image } = loadedArt();
        view.rerender(<Stage tis={{ images: [{ ...cover, data: 'https://media.example/new.gif' }] }} />);
        expect(view.getByAltText('Cover')).not.toBe(image);
        expect(view.getByAltText('Cover').closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        expect(view.getAllByRole('button', { name: 'View artwork fullscreen' })).toHaveLength(2);
    });
});

describe('token artwork fullscreen', () => {
    it.each(['click', 'Enter', ' ', 'icon'])('opens through %s with a native modal dialog', (action) => {
        const { show } = mockDialog();
        const { view, image } = loadedArt();
        if (action === 'click') fireEvent.click(image);
        else if (action === 'icon') fireEvent.click(view.container.querySelector('button'));
        else fireEvent.keyDown(image, { key: action });
        expect(show).toHaveBeenCalledTimes(1);
        const dialog = view.getByRole('dialog', { name: 'Artwork fullscreen' });
        expect(within(dialog).getByRole('img').getAttribute('src')).toBe(cover.data);
        expect(rule('.artworkViewport img')).toMatch(/max-width: 100%;[\s\S]*max-height: 100%;[\s\S]*object-fit: contain;/);
        expect(rule('.artworkViewport img')).toMatch(/width: 100%; height: 100%;/);
    });

    it.each(['Escape', 'close button', 'outside art', 'dialog background'])('closes through %s and restores focus to the artwork', (action) => {
        const { close } = mockDialog();
        const { view, image } = loadedArt();
        fireEvent.click(view.container.querySelector('button'));
        const dialog = view.getByRole('dialog');
        if (action === 'Escape') fireEvent(dialog, new Event('cancel', { cancelable: true }));
        else if (action === 'close button') fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        else if (action === 'outside art') fireEvent.click(within(dialog).getByRole('img').parentElement);
        else fireEvent.click(dialog);
        expect(close).toHaveBeenCalledTimes(1);
        expect(view.queryByRole('dialog')).toBeNull();
        expect(dialog.querySelector('img')).toBeNull();
        expect(document.activeElement).toBe(image);
    });

});

describe('token artwork hit testing', () => {
    it('keeps the dialog open when an image without natural dimensions is clicked', () => {
        const { close } = mockDialog();
        const { view, image } = loadedArt();
        fireEvent.click(image);
        fireEvent.click(within(view.getByRole('dialog')).getByRole('img'));
        expect(close).not.toHaveBeenCalled();
    });

    it.each([[100, 100, 600, 600], [400, 100, 1000, 250]])('fits %i by %i art so empty margins belong to the viewport', (width, height, fittedWidth, fittedHeight) => {
        const { close } = mockDialog();
        const { view, image } = loadedArt();
        fireEvent.click(image);
        const original = within(view.getByRole('dialog')).getByRole('img');
        Object.defineProperties(original, {
            naturalWidth: { value: width },
            naturalHeight: { value: height },
        });
        Object.defineProperties(original.parentElement, {
            clientWidth: { value: 1000 }, clientHeight: { value: 600 },
        });
        fireEvent.load(original);
        expect(original.style.width).toBe(`${fittedWidth}px`);
        expect(original.style.height).toBe(`${fittedHeight}px`);
        fireEvent.click(original);
        expect(close).not.toHaveBeenCalled();
        fireEvent.click(original.parentElement);
        expect(close).toHaveBeenCalledTimes(1);
    });

});

describe('token artwork originals', () => {
    it('keeps the current GIF and defers the dialog image until opening', () => {
        mockDialog();
        const { view, image } = loadedArt([cover, large, hires]);
        expect(image.getAttribute('src')).toBe(cover.data);
        expect(view.container.querySelector('dialog img')).toBeNull();
        expect(view.container.querySelector('canvas, source, [srcset], a[href="' + hires.data + '"]')).toBeNull();
        fireEvent.click(image);
        const dialog = view.getByRole('dialog');
        expect(within(dialog).getByRole('img').getAttribute('src')).toBe(hires.data);
        const link = within(dialog).getByRole('link', { name: 'Open original' });
        expect(link.getAttribute('href')).toBe(hires.data);
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    it.each([
        [[{ ...hires, data: 'javascript:alert(1)' }, large], large.data],
        [[{ ...hires, locked: true }, large], large.data],
        [[{ ...hires, data: 'http://media.example/unsafe.gif' }], cover.data],
        [[{ ...hires, data: ' https://media.example/safe.gif ' }], 'https://media.example/safe.gif'],
        [[{ ...hires, data: '/files/original.gif' }], '/files/original.gif'],
    ])('uses only safe and unlocked original candidates %#', (alternatives, expected) => {
        mockDialog();
        const view = render(<Stage tis={{ images: [cover, ...alternatives] }} isFilePath={(value) => value.startsWith('/files/')} />);
        const image = view.getByAltText('Cover');
        fireEvent.load(image);
        fireEvent.click(image);
        expect(within(view.getByRole('dialog')).getByRole('img').getAttribute('src')).toBe(expected);
        expect(view.getByRole('link', { name: 'Open original' }).getAttribute('href')).toBe(expected);
    });

    it('does not create controls for a refused displayed URL', () => {
        const view = render(<Stage tis={{ images: [{ ...cover, data: 'javascript:alert(1)' }, hires] }} />);
        expect(view.getByText('Cover', { selector: 'p' })).toBeTruthy();
        expect(view.container.querySelector('dialog, button')).toBeNull();
    });
});

describe('other token media retain their presentation', () => {
    it.each(['video', 'audio', 'html', 'off'])('keeps %s in the existing frame without fullscreen controls', (kind) => {
        const tis = { images: [cover] };
        if (kind === 'html' || kind === 'off') tis.html = '<p>Game</p>';
        else tis[kind] = [{ data: 'https://media.example/file' }];
        const view = render(<Stage tis={tis} media={kind === 'off' ? 'never' : 'always'} />);
        const frame = view.container.querySelector('[class*="p-stage-frame"]');
        expect(frame).toBeTruthy();
        expect(rule('.p-stage-frame {')).toContain('aspect-ratio: 16 / 9;');
        expect(view.container.querySelector('dialog, [class*="artworkImage"]')).toBeNull();
        if (kind === 'html') expect(frame.querySelector('iframe').getAttribute('sandbox')).toBe(FRAME_SANDBOX);
        if (kind === 'video') expect(frame.querySelector('video').getAttribute('poster')).toBe(cover.data);
        if (kind === 'audio') expect(frame.querySelector('audio[controls]')).toBeTruthy();
        if (kind === 'off') expect(within(frame).getByText('Token media is off in Settings')).toBeTruthy();
    });

    it('keeps the no-picture placeholder without image controls', () => {
        const view = render(<Stage tis={{}} />);
        expect(view.getByRole('heading', { name: 'Token art' })).toBeTruthy();
        expect(view.container.querySelector('dialog, button, img')).toBeNull();
    });
});
