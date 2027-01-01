// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OverviewTab } from '../../src/pages/token/OverviewTab.jsx';
import { FRAME_SANDBOX } from '../../src/tis/sandboxDoc.js';

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

const readText = vi.fn();
const testDir = dirname(fileURLToPath(import.meta.url));

const media = Object.freeze({
    video: { title: 'Trailer', data: 'https://media.example/trailer.mp4' },
    audio: { title: 'Theme', data: 'https://media.example/theme.mp3' },
    image: { title: 'Cover', data: 'https://media.example/cover.png' },
});

const fixtures = Object.freeze({
    html: {
        html: '<main data-game>Game</main>',
        video: [media.video],
        audio: [media.audio],
        images: [media.image],
    },
    video: {
        video: [media.video],
        audio: [media.audio],
        images: [media.image],
    },
    audio: {
        audio: [media.audio],
        images: [media.image],
    },
    image: {
        images: [media.image],
    },
});

function stageCard(view) {
    return view.getByRole('heading', { name: 'Published media' }).closest('section');
}

function renderedKinds(stage) {
    return {
        html: within(stage).queryByRole('button', {
            name: 'Load interactive content',
        }) !== null,
        video: stage.querySelector('video') !== null,
        audio: stage.querySelector('audio') !== null,
        image: within(stage).queryByRole('img') !== null,
    };
}

describe('Token Overview layout 23', () => {
    it('renders the panel headings, stage, and published information', () => {
        const view = render(<OverviewTab tis={{
            name: 'Velvet Duck',
            description: 'A tiny on-chain world.',
            files: [{ name: 'readme.txt', type: 'text/plain' }],
            images: [media.image],
        }} readText={readText} />);

        expect(view.getByText('Creator overview')).toBeTruthy();
        expect(view.getByText('1 file')).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Published media' })).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Published information' })).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Velvet Duck' })).toBeTruthy();
        expect(view.getByText((_, element) => element.tagName === 'P' && element.textContent === 'A tiny on-chain world.')).toBeTruthy();
    });

    it('keeps the ruled two-column layout and mobile collapse in CSS', async () => {
        const css = await readFile(join(testDir, '../../src/pages/token/overview.module.css'), 'utf8');

        expect(css).toMatch(/\.overview\s*{[^}]*display:\s*grid;/s);
        expect(css).toMatch(
            /grid-template-columns:\s*minmax\(0, 2fr\) minmax\(280px, 1fr\);/,
        );
        expect(css).toMatch(/\.overview\s*>\s*\*\s*{[^}]*height:\s*100%;/s);
        expect(css).toMatch(
            /@media\s*\(max-width:\s*720px\)\s*{[\s\S]*grid-template-columns:\s*minmax\(0, 1fr\);/,
        );
    });

    it.each([
        'html',
        'video',
        'audio',
        'image',
    ])('chooses only %s at its ruled priority', (kind) => {
        const view = render(<OverviewTab tis={fixtures[kind]} readText={readText} />);
        const stage = stageCard(view);
        const kinds = renderedKinds(stage);

        expect(kinds[kind]).toBe(true);
        expect(Object.entries(kinds).filter(([name, present]) => name !== kind && present))
            .toEqual([]);
    });

    it('does not create the HTML frame until the user clicks', () => {
        const view = render(<OverviewTab tis={fixtures.html} readText={readText} />);

        expect(view.container.querySelector('iframe')).toBeNull();
        expect(view.getByText('Runs in a locked-down frame')).toBeTruthy();

        fireEvent.click(view.getByRole('button', { name: 'Load interactive content' }));
        const frame = view.getByTitle('Interactive content');

        expect(frame.getAttribute('sandbox')).toBe(FRAME_SANDBOX);
        expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
        expect(frame.getAttribute('srcdoc')).toContain('<main data-game>Game</main>');
    });

    it('gives the stage load button the accessible name Load interactive content', () => {
        const view = render(<OverviewTab tis={fixtures.html} readText={readText} />);

        expect(view.getByRole('button', { name: 'Load interactive content' })).toBeTruthy();
    });

    it('renders a javascript Website as text without a link', () => {
        const view = render(<OverviewTab tis={{
            name: 'Unsafe link',
            website: 'javascript:alert(1)',
            files: [],
            images: [media.image],
        }} readText={readText} />);
        const card = view.getByRole('heading', { name: 'Published information' })
            .closest('section');

        expect(within(card).getByText('javascript:alert(1)')).toBeTruthy();
        expect(within(card).queryByRole('link')).toBeNull();
        expect(view.getByText('0 files')).toBeTruthy();
    });
});
