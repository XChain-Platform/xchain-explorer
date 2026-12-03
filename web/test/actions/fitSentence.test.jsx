// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionDetails } from '../../src/actions/ActionDetails.jsx';

const ADDRESS = 'tb1qn0jnafa3uyf8qm3ycxfr2gqv8ud6tgr3ahml8c';
const CHAR_WIDTH = 10;

let availableWidth;
let resize;

class ResizeObserverStub {
    constructor(callback) {
        resize = callback;
    }

    observe() {}

    disconnect() {}
}

function dimensions(element) {
    vi.spyOn(element, 'clientWidth', 'get').mockImplementation(() => availableWidth);
    vi.spyOn(element, 'scrollWidth', 'get').mockImplementation(
        () => element.textContent.length * CHAR_WIDTH,
    );
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resize = undefined;
});

describe('fitted action sentences', () => {
    it('cuts only for overflow, restores on resize, and keeps the full accessible name', () => {
        availableWidth = 1000;
        vi.stubGlobal('ResizeObserver', ResizeObserverStub);
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[{ text: 'From ' }, { address: ADDRESS }, { text: ' sent tokens' }]}
            />,
        );
        const sentence = view.container.firstElementChild;
        dimensions(sentence);

        act(() => resize());
        let link = view.getByRole('link', { name: ADDRESS });
        expect(link.textContent).toBe(ADDRESS);

        const fullWidth = sentence.textContent.length * CHAR_WIDTH;
        availableWidth = fullWidth - 7 * CHAR_WIDTH;
        act(() => resize());
        link = view.getByRole('link', { name: ADDRESS });
        expect(link.textContent).toMatch(/^(.+)…(.+)$/);
        const [, head, tail] = link.textContent.match(/^(.+)…(.+)$/);
        expect(head).toHaveLength(tail.length);
        expect(ADDRESS.length - link.textContent.length).toBeGreaterThanOrEqual(7);
        expect(ADDRESS.length - link.textContent.length).toBeLessThanOrEqual(8);
        expect(link.getAttribute('title')).toBe(ADDRESS);
        expect(link.getAttribute('aria-label')).toBe(ADDRESS);

        availableWidth = 1000;
        act(() => resize());
        expect(view.getByRole('link', { name: ADDRESS }).textContent).toBe(ADDRESS);
    });
});
