// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';

const cover = { title: 'Cover', data: 'https://media.example/cover.gif' };
const hires = { type: 'hires', data: 'https://media.example/original.gif' };
const methods = Object.fromEntries(['showModal', 'close'].map((name) => [
    name, Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, name),
]));
const testDir = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(testDir, '../../src/pages/token/stage.module.css'), 'utf8');

beforeEach(() => {
    vi.useFakeTimers();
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
    for (const [name, descriptor] of Object.entries(methods)) {
        if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, name, descriptor);
        else delete HTMLDialogElement.prototype[name];
    }
});

function tick(time = 200) {
    act(() => vi.advanceTimersByTime(time));
}

function renderArt() {
    const view = render(<Stage tis={{ images: [cover, hires] }} />);
    return { view, image: view.getByAltText('Cover') };
}

function openArt() {
    const result = renderArt();
    fireEvent.load(result.image);
    fireEvent.click(result.image);
    const dialog = result.view.getByRole('dialog');
    return { ...result, dialog, original: within(dialog).getByRole('img') };
}

describe('artwork loading delay and completion', () => {
    it('shows one shared spinner and centred status after 200ms without affecting layout', () => {
        const { view, image } = renderArt();
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        tick(199);
        expect(view.queryByRole('status')).toBeNull();
        tick(1);
        const status = view.getByRole('status');
        expect(status.textContent).toBe('Loading artwork');
        expect(status.querySelector('[aria-hidden="true"]').className).toContain('spinner');
        expect(status.getAttribute('data-compact')).toBe('false');
        expect(css).toMatch(/\.artworkLoading\s*\{[^}]*position: absolute;[^}]*inset: 0;/);
        expect(css).toMatch(/\.artworkLoading\s*\{[^}]*pointer-events: none;/);
        expect(css).toMatch(/\.artworkLoading\s*\{[^}]*align-items: center;[^}]*justify-content: center;/);
        expect(status.closest('[aria-busy="true"]')).toBeNull();
    });

    it.each(['load', 'error'])('removes the status and busy state on %s', (event) => {
        const { view, image } = renderArt();
        tick();
        expect(view.getByRole('status')).toBeTruthy();
        fireEvent[event](image);
        expect(view.queryByRole('status')).toBeNull();
        expect(view.container.querySelector('[aria-busy="true"]')).toBeNull();
        if (event === 'error') expect(view.getByText('Cover', { selector: 'p' })).toBeTruthy();
        tick(500);
        expect(view.queryByRole('status')).toBeNull();
    });
});

describe('fast artwork and token changes', () => {
    it.each(['cache', 'load event'])('never flashes for an image completed through %s', (completion) => {
        if (completion === 'cache') {
            vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
            vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(240);
        }
        const { view, image } = renderArt();
        if (completion === 'load event') { tick(100); fireEvent.load(image); }
        tick(500);
        expect(view.queryByRole('status')).toBeNull();
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('false');
    });

    it('restarts the delay and announcement after new token data with the same URL', () => {
        const { view, image } = renderArt();
        tick();
        const previous = view.getByRole('status');
        fireEvent.load(image);
        view.rerender(<Stage tis={{ name: 'Next token', images: [cover, hires] }} />);
        expect(view.queryByRole('status')).toBeNull();
        expect(view.getByAltText('Cover').closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        tick();
        expect(view.getByRole('status')).not.toBe(previous);
    });
});

describe('progressive artwork loading', () => {
    it('moves the same status to a corner when dimensions arrive without a load event', () => {
        const { view, image } = renderArt();
        tick();
        const status = view.getByRole('status');
        Object.defineProperties(image, { naturalWidth: { value: 1000 }, naturalHeight: { value: 600 } });
        tick(100);
        expect(view.getByRole('status')).toBe(status);
        expect(status.getAttribute('data-compact')).toBe('true');
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        expect(css).toMatch(/\.artworkLoading\[data-compact='true'\]\s*\{[^}]*inset: min\(var\(--xc-space-2\), 5%\) auto auto[^}]*font-size: var\(--xc-text-xs\)/);
        fireEvent.click(view.container.querySelector('button'));
        expect(view.getByRole('dialog')).toBeTruthy();
    });

    it('uses the shared spinner reduced motion rule', () => {
        const { view } = renderArt();
        tick();
        expect(view.getByRole('status').querySelector('[aria-hidden="true"]')).toBeTruthy();
        const pin = JSON.parse(readFileSync(join(testDir, '../../wallet-pin.json'), 'utf8')).commit;
        const spinnerCss = readFileSync(join(testDir, `../../.wallet-kit/${pin}/packages/core/src/ui/Button.module.css`), 'utf8');
        expect(spinnerCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.spinner\s*\{\s*animation: none;/);
    });
});

describe('fullscreen artwork loading', () => {
    it.each(['load', 'error'])('shows a delayed status for the larger original and ends it on %s', (event) => {
        const { dialog, original } = openArt();
        expect(original.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        expect(within(dialog).queryByRole('status')).toBeNull();
        tick();
        expect(within(dialog).getByRole('status').textContent).toBe('Loading artwork');
        fireEvent[event](original);
        expect(within(dialog).queryByRole('status')).toBeNull();
        if (event === 'load') expect(original.closest('[aria-busy]').getAttribute('aria-busy')).toBe('false');
        else {
            const fallback = within(dialog).getByRole('img');
            expect(fallback.getAttribute('src')).toBe(cover.data);
            tick();
            expect(within(dialog).getByRole('status')).toBeTruthy();
            fireEvent.load(fallback);
            expect(within(dialog).queryByRole('status')).toBeNull();
        }
    });

    it('keeps a single corner announcement during partial original loading and stops on final failure', () => {
        const { dialog, original } = openArt();
        tick();
        const status = within(dialog).getByRole('status');
        Object.defineProperties(original, { naturalWidth: { value: 2000 }, naturalHeight: { value: 1200 } });
        tick(100);
        expect(within(dialog).getByRole('status')).toBe(status);
        expect(status.getAttribute('data-compact')).toBe('true');
        fireEvent.error(original);
        const fallback = within(dialog).getByRole('img');
        tick();
        fireEvent.error(fallback);
        tick(500);
        expect(within(dialog).queryByRole('status')).toBeNull();
        expect(dialog.querySelector('[aria-busy="true"]')).toBeNull();
    });
});

describe('fullscreen cache and cleanup', () => {
    it('does not flash for a cached original', () => {
        const { view, image } = renderArt();
        fireEvent.load(image);
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(240);
        fireEvent.click(image);
        const dialog = view.getByRole('dialog');
        tick(500);
        expect(within(dialog).queryByRole('status')).toBeNull();
        expect(within(dialog).getByRole('img').closest('[aria-busy]').getAttribute('aria-busy')).toBe('false');
    });

    it('cancels pending indicators on close and unmount', () => {
        const { view, image } = openArt();
        fireEvent.click(view.getByRole('button', { name: 'Close artwork' }));
        tick();
        expect(view.queryByRole('status')).toBeNull();
        fireEvent.click(image);
        tick();
        expect(view.getByRole('status')).toBeTruthy();
        view.unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
