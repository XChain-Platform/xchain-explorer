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

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Stage } from '../../src/pages/token/Stage.jsx';
import { FRAME_SANDBOX } from '../../src/tis/sandboxDoc.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const unusedRead = vi.fn();
const isFilePath = (value) => value.startsWith('/files/');

const fixtures = {
    html: { html: '<main>Game</main>' },
    video: { video: [{ title: 'Trailer', data: 'https://media.example/trailer.mp4' }] },
    audio: { audio: [{ title: 'Theme', data: 'https://media.example/theme.mp3' }] },
    image: { images: [{ title: 'Cover', data: 'https://media.example/cover.png' }] },
};

function renderedKinds(view) {
    return {
        html: view.queryByRole('button', { name: 'Load interactive content' }) !== null,
        video: view.container.querySelector('video') !== null,
        audio: view.container.querySelector('audio') !== null,
        image: view.container.querySelector('img') !== null,
    };
}

describe('Stage media selection', () => {
    it.each(Object.keys(fixtures))('renders only the selected %s kind', (kind) => {
        const view = render(
            <Stage tis={fixtures[kind]} isFilePath={isFilePath} readText={unusedRead} />,
        );
        const kinds = renderedKinds(view);

        expect(kinds[kind]).toBe(true);
        expect(Object.entries(kinds).filter(([name, present]) => name !== kind && present))
            .toEqual([]);
    });

    it('shows the Token art placeholder when there is no stage media', () => {
        const view = render(<Stage tis={{ name: 'Empty' }} readText={unusedRead} />);
        expect(view.getByRole('heading', { name: 'Token art' })).toBeTruthy();
    });

    it('renders safe thumbnails under the stage beside their labels', () => {
        const view = render(
            <Stage
                tis={{
                    images: [
                        { title: 'Main art', data: 'https://media.example/main.png' },
                        { title: 'Detail art', data: 'https://media.example/detail.png' },
                    ],
                }}
                readText={unusedRead}
            />,
        );
        expect(view.getByText('Detail art').previousElementSibling?.tagName).toBe('IMG');
    });
});

describe('Stage interactive content', () => {
    it('waits for a click before sandboxing inline markup', () => {
        const view = render(
            <Stage tis={{ html: '<main data-game>Game</main>' }} readText={unusedRead} />,
        );

        expect(view.container.querySelector('iframe')).toBeNull();
        expect(view.getByText('Runs in a locked-down frame')).toBeTruthy();
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));

        const frame = view.getByTitle('Interactive content');
        expect(frame.getAttribute('sandbox')).toBe(FRAME_SANDBOX);
        expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
        expect(frame.getAttribute('srcdoc')).toContain('<main data-game>Game</main>');
        expect(frame.getAttribute('srcdoc')).toContain('xchain-iframe-height');
    });

    it('loads an HTTPS tis.html value as the frame src', () => {
        const view = render(
            <Stage tis={{ html: 'https://media.example/game' }} readText={unusedRead} />,
        );
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));

        const frame = view.getByTitle('Interactive content');
        expect(frame.getAttribute('src')).toBe('https://media.example/game');
        expect(frame.hasAttribute('srcdoc')).toBe(false);
    });

    it('reads a recognized file path exactly once into srcdoc', async () => {
        const readText = vi.fn().mockResolvedValue('<article>File game</article>');
        const view = render(
            <Stage
                tis={{ files: [{ type: 'text/html', title: 'File game', data: '/files/7/raw' }] }}
                isFilePath={isFilePath}
                readText={readText}
            />,
        );
        expect(view.getByRole('heading', { name: 'File game' })).toBeTruthy();
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));

        const frame = await view.findByTitle('Interactive content');
        expect(readText).toHaveBeenCalledTimes(1);
        expect(readText).toHaveBeenCalledWith('/files/7/raw');
        expect(frame.getAttribute('srcdoc')).toContain('<article>File game</article>');
    });

    it('shows a refused HTML file as text without reading it', () => {
        const readText = vi.fn();
        const view = render(
            <Stage
                tis={{
                    files: [{
                        type: 'text/html',
                        title: 'Unsafe game',
                        data: 'javascript:alert(1)',
                    }],
                }}
                isFilePath={isFilePath}
                readText={readText}
            />,
        );
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));

        expect(view.getByText('Unsafe game', { selector: 'p' })).toBeTruthy();
        expect(view.container.querySelector('iframe')).toBeNull();
        expect(readText).not.toHaveBeenCalled();
    });

    it('shows a read failure without mounting a frame', async () => {
        const readText = vi.fn().mockRejectedValue(new Error('unavailable'));
        const view = render(
            <Stage
                tis={{ files: [{ type: 'text/html', data: '/files/9/raw' }] }}
                isFilePath={isFilePath}
                readText={readText}
            />,
        );
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));

        await view.findByText('Interactive content could not be loaded');
        expect(view.container.querySelector('iframe')).toBeNull();
    });

    it('resizes only for messages from its own frame and removes the listener', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const remove = vi.spyOn(window, 'removeEventListener');
        const view = render(<Stage tis={{ html: '<p>Resize</p>' }} readText={unusedRead} />);
        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));
        const frame = view.getByTitle('Interactive content');
        const messageCall = add.mock.calls.find(([type]) => type === 'message');

        window.dispatchEvent(new MessageEvent('message', {
            source: window,
            data: { type: 'xchain-iframe-height', height: 900 },
        }));
        expect(frame.style.height).toBe('');

        window.dispatchEvent(new MessageEvent('message', {
            source: frame.contentWindow,
            data: { type: 'xchain-iframe-height', height: 12 },
        }));
        expect(frame.style.height).toBe('50px');

        window.dispatchEvent(new MessageEvent('message', {
            source: frame.contentWindow,
            data: { type: 'xchain-iframe-height', height: 25_000 },
        }));
        expect(frame.style.height).toBe('20000px');

        view.unmount();
        expect(remove).toHaveBeenCalledWith('message', messageCall[1]);
    });
});

describe('Stage unsafe media', () => {
    it('renders a refused video value as its title with no video element', () => {
        const view = render(
            <Stage
                tis={{ video: [{ title: 'Unsafe trailer', data: 'javascript:alert(1)' }] }}
                readText={unusedRead}
            />,
        );
        expect(view.getByText('Unsafe trailer')).toBeTruthy();
        expect(view.container.querySelector('video')).toBeNull();
    });
});
