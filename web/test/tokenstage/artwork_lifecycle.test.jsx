// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Stage } from '../../src/pages/token/Stage.jsx';

const cover = { title: 'Cover', data: 'https://media.example/cover.gif' };
const hires = { title: 'Original', type: 'hires', data: 'https://media.example/original.gif' };
const nextOriginal = 'https://media.example/next.gif';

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
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function () {
        this.setAttribute('open', '');
    } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function () {
        this.removeAttribute('open');
        this.dispatchEvent(new Event('close'));
    } });
}

function changedTis(tis, change) {
    if (change === 'token data') return { ...tis, name: 'Replacement token' };
    tis.images[1] = { ...hires, data: nextOriginal };
    return tis;
}

describe('artwork revision closes fullscreen', () => {
    it.each(['token data', 'original'])('closes on changed %s with the same displayed URL', (change) => {
        mockDialog();
        const tis = { images: [cover, hires] };
        const view = render(<Stage tis={tis} />);
        fireEvent.load(view.getByAltText('Cover'));
        fireEvent.click(view.getByAltText('Cover'));
        const previousDialog = view.getByRole('dialog');
        expect(within(previousDialog).getByRole('img').getAttribute('src')).toBe(hires.data);
        view.rerender(<Stage tis={changedTis(tis, change)} />);
        expect(view.queryByRole('dialog')).toBeNull();
        expect(view.container.querySelector('dialog img')).toBeNull();
        expect(previousDialog.isConnected).toBe(false);
        fireEvent.load(view.getByAltText('Cover'));
        expect(view.container.querySelector('dialog img')).toBeNull();
        fireEvent.click(view.getByAltText('Cover'));
        expect(within(view.getByRole('dialog')).getByRole('img').getAttribute('src'))
            .toBe(change === 'original' ? nextOriginal : hires.data);
    });

    it.each(['token data', 'original'])('clears an earlier error on changed %s', (change) => {
        mockDialog();
        const tis = { images: [cover, hires] };
        const view = render(<Stage tis={tis} />);
        fireEvent.error(view.getByAltText('Cover'));
        expect(view.queryByAltText('Cover')).toBeNull();
        view.rerender(<Stage tis={changedTis(tis, change)} />);
        const image = view.getByAltText('Cover');
        expect(image.closest('[aria-busy]').getAttribute('aria-busy')).toBe('true');
        fireEvent.load(image);
        expect(view.getAllByRole('button', { name: 'View artwork fullscreen' })).toHaveLength(2);
        expect(view.container.querySelector('dialog img')).toBeNull();
    });
});

describe('artwork without native modal support', () => {
    it.each([
        ['https://media.example/safe.gif', ' https://media.example/safe.gif '],
        ['/files/original.gif', '/files/original.gif'],
    ])('uses a plain safe original link to %s without fullscreen controls', (expected, data) => {
        Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: undefined });
        const view = render(<Stage tis={{ images: [cover, { ...hires, data }] }}
            isFilePath={(value) => value.startsWith('/files/')} />);
        const image = view.getByAltText('Cover');
        fireEvent.load(image);
        const link = image.closest('a');
        expect(link).not.toBeNull();
        expect(link.getAttribute('href')).toBe(expected);
        expect(link.getAttribute('target')).toBe('_blank');
        expect(link.getAttribute('rel')).toBe('noopener noreferrer');
        expect(image.getAttribute('role')).toBeNull();
        expect(image.getAttribute('tabindex')).toBeNull();
        expect(view.container.querySelector('dialog, button')).toBeNull();
        link.addEventListener('click', (event) => event.preventDefault());
        expect(() => fireEvent.click(image)).not.toThrow();
    });
});

describe('artwork thumbnail preservation', () => {
    it('renders every baseline thumbnail label and safe image immediately in order', () => {
        const large = { title: 'Large', type: 'large', data: 'https://media.example/large.gif' };
        const unsafe = { title: 'Refused', type: 'large', data: 'javascript:alert(1)' };
        const locked = { title: 'Locked', data: 'https://media.example/locked.gif', locked: true };
        const view = render(<Stage tis={{ images: [cover, large, hires, unsafe, locked] }} />);
        const row = view.container.querySelector('[class*="p-thumbs"]');
        expect(row).not.toBeNull();
        expect([...row.children].map((entry) => entry.textContent)).toEqual(['Large', 'Original', 'Refused']);
        expect([...row.children].map((entry) => entry.querySelector('img')?.getAttribute('src') ?? null))
            .toEqual([large.data, hires.data, null]);
        for (const image of row.querySelectorAll('img')) {
            expect(image.getAttribute('alt')).toBe('');
            expect(image.getAttribute('loading')).toBeNull();
        }
        expect(view.queryByText('Locked')).toBeNull();
        expect(view.container.querySelector('dialog img')).toBeNull();
    });
});

describe('artwork already completed before listeners attach', () => {
    it('enables fullscreen for a successful cached image without a load event', () => {
        mockDialog();
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(240);
        const view = render(<Stage tis={{ images: [cover] }} />);
        expect(view.getByAltText('Cover').closest('[aria-busy]').getAttribute('aria-busy')).toBe('false');
        fireEvent.click(view.getByAltText('Cover'));
        expect(view.getByRole('dialog')).toBeTruthy();
    });

    it('shows the label for a completed broken image without an error event', () => {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0);
        const view = render(<Stage tis={{ images: [cover] }} />);
        expect(view.queryByAltText('Cover')).toBeNull();
        expect(view.getByText('Cover', { selector: 'p' })).toBeTruthy();
        expect(view.container.querySelector('dialog, button')).toBeNull();
    });
});
