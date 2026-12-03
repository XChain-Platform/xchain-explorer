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
import { detailsCell } from '../../src/lists/cells.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';

const ADDRESS = 'tb1qn0jnafa3uyf8qm3ycxfr2gqv8ud6tgr3ahml8c';
const CHAR_WIDTH = 10;

let availableWidth;
let observed;
let resize;

class ResizeObserverStub {
    constructor(callback) {
        resize = callback;
    }

    observe(element) {
        observed = element;
    }

    disconnect() {}
}

function dimensions(cell, sentence) {
    vi.spyOn(cell, 'clientWidth', 'get').mockImplementation(() => availableWidth);
    vi.spyOn(sentence, 'scrollWidth', 'get').mockImplementation(
        () => sentence.textContent.length * CHAR_WIDTH,
    );
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    observed = undefined;
    resize = undefined;
});

describe('fitted action sentences', () => {
    it('cuts only for overflow, restores on resize, and keeps the full accessible name', () => {
        availableWidth = 1000;
        vi.stubGlobal('ResizeObserver', ResizeObserverStub);
        const view = render(
            <DataTable
                columns={[detailsCell('Details')]}
                context={{ coin: 'TBTC' }}
                rows={[{
                    action: 'SEND',
                    amount: '5',
                    destination: 'recipient',
                    source: ADDRESS,
                    tick: 'TEST',
                }]}
            />,
        );
        const cell = view.getByRole('cell');
        const sentence = cell.querySelector('[data-fit-sentence]');
        dimensions(cell, sentence);

        act(() => resize());
        expect(observed).toBe(cell);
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
