/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************/

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Stage } from '../../src/pages/token/Stage.jsx';

const poster = { title: 'Game poster', data: 'https://media.example/poster.png' };
const htmlTis = {
    html: '<main>Game</main>',
    images: [poster],
};

function setMediaPreference(value) {
    localStorage.setItem('xchain-explorer.pref.media', value);
}

afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('token stage media preference', () => {
    it('keeps the poster and load button in click mode', () => {
        setMediaPreference('click');
        const view = render(<Stage tis={htmlTis} readText={vi.fn()} />);

        expect(view.container.querySelector('img')?.getAttribute('src')).toBe(poster.data);
        expect(view.getByRole('button', { name: 'Load interactive content' })).toBeTruthy();
        expect(view.container.querySelector('iframe')).toBeNull();
    });

    it('loads HTML, video, and audio immediately in always mode', async () => {
        setMediaPreference('always');
        const htmlView = render(<Stage tis={htmlTis} readText={vi.fn()} />);

        expect(htmlView.queryByRole('button', { name: 'Load interactive content' })).toBeNull();
        expect(await htmlView.findByTitle('Interactive content')).toBeTruthy();
        htmlView.unmount();

        const videoView = render(<Stage tis={{
            video: [{ title: 'Trailer', data: 'https://media.example/trailer.mp4' }],
            images: [poster],
        }} readText={vi.fn()} />);
        expect(videoView.container.querySelector('video')?.getAttribute('src'))
            .toBe('https://media.example/trailer.mp4');
        videoView.unmount();

        const audioView = render(<Stage tis={{
            audio: [{ title: 'Theme', data: 'https://media.example/theme.mp3' }],
            images: [poster],
        }} readText={vi.fn()} />);
        expect(audioView.container.querySelector('audio')?.getAttribute('src'))
            .toBe('https://media.example/theme.mp3');
    });

    it('shows only the poster and muted settings line in never mode', () => {
        setMediaPreference('never');
        const view = render(<Stage tis={htmlTis} readText={vi.fn()} />);

        expect(view.container.querySelector('img')?.getAttribute('src')).toBe(poster.data);
        expect(view.container.querySelectorAll('img')).toHaveLength(1);
        expect(view.getByText('Token media is off in Settings').style.color)
            .toBe('var(--xc-text-muted)');
        expect(view.queryByRole('button', { name: 'Load interactive content' })).toBeNull();
        expect(view.container.querySelector('iframe')).toBeNull();
    });
});
