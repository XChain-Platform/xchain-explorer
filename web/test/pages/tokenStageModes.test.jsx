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

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const poster = { title: 'Game poster', data: 'https://media.example/poster.png' };
const htmlTis = {
    files: [{ type: 'text/html', title: 'Game', data: '/files/game.html' }],
    images: [poster],
};
const isFilePath = (value) => value.startsWith('/files/');

function renderHtml(media, readText = vi.fn()) {
    return render(
        <Stage
            tis={htmlTis}
            isFilePath={isFilePath}
            readText={readText}
            media={media}
        />,
    );
}

describe('Stage media modes', () => {
    it.each([undefined, 'unexpected'])('uses click mode for %s', (media) => {
        const view = renderHtml(media);

        expect(view.getByRole('button', { name: 'Load interactive content' })).toBeTruthy();
        expect(view.container.querySelector('iframe')).toBeNull();
    });

    it('loads HTML on mount in always mode without showing the button', async () => {
        const readText = vi.fn().mockResolvedValue('<main>Game</main>');
        const view = renderHtml('always', readText);

        expect(view.queryByRole('button', { name: 'Load interactive content' })).toBeNull();
        const frame = await view.findByTitle('Interactive content');
        expect(frame.getAttribute('srcdoc')).toContain('<main>Game</main>');
        expect(readText).toHaveBeenCalledTimes(1);
    });

    it('shows only the poster and settings line for HTML in never mode', () => {
        const readText = vi.fn();
        const view = renderHtml('never', readText);

        expect(view.container.querySelector('img')).toBeTruthy();
        expect(view.getByText('Token media is off in Settings')).toBeTruthy();
        expect(view.queryByRole('button', { name: 'Load interactive content' })).toBeNull();
        expect(view.container.querySelector('iframe')).toBeNull();
        expect(readText).not.toHaveBeenCalled();
    });

    it('suppresses video in never mode', () => {
        const view = render(
            <Stage
                tis={{
                    video: [{ title: 'Trailer', data: 'https://media.example/trailer.mp4' }],
                    images: [poster],
                }}
                readText={vi.fn()}
                media="never"
            />,
        );

        expect(view.container.querySelector('video')).toBeNull();
        expect(view.getByText('Token media is off in Settings')).toBeTruthy();
    });
});
