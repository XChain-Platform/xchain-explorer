// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    cleanup, fireEvent, render, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ViewContext } from '../../src/style-guide/frames.jsx';
import ValuesSection, {
    order, sections,
} from '../../src/style-guide/sections/ValuesSection.jsx';

const GUIDANCE_TERMS = [
    'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
];
const TEST_ADDRESS = 'tb1ql64k3uy9zgamkck5v6zwf7zantafzggse38nnl';

const COMPONENT_ASSERTIONS = {
    'ellipsis-text': (root) => {
        const value = within(root).getByTitle('Short name');
        expect(value.textContent).toBe('Short name');
        expect(value.className).toContain('ellipsis');
        expect(within(root).getByRole('link').getAttribute('href'))
            .toBe('https://example.com/project');
    },
    amount: (root) => {
        expect(root.querySelector('.xe-amount')).not.toBeNull();
    },
    'token-icon': (root) => {
        expect(root.querySelector('img[width="16"][height="16"][loading="lazy"]'))
            .not.toBeNull();
    },
    'address-text': (root) => {
        expect(root.querySelector(`span[aria-label="${TEST_ADDRESS}"][dir="ltr"]`))
            .not.toBeNull();
    },
    'chain-chip': (root) => {
        const chip = root.firstElementChild;
        expect(chip?.tagName).toBe('SPAN');
        expect(chip?.textContent).toContain('Bitcoin');
        expect(chip?.querySelector('img[width="16"][height="16"]')).not.toBeNull();
    },
    'chain-badge': (root) => {
        expect(root.querySelector('[role="img"][aria-label="Bitcoin"]')).not.toBeNull();
    },
    'asset-mark': (root) => {
        expect(root.querySelector('[data-asset-mark]')).not.toBeNull();
    },
    tag: (root) => {
        const tag = [...root.children].find((child) => child.textContent === 'Pending');
        expect(tag?.tagName).toBe('SPAN');
    },
};

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

function renderValues() {
    return render(
        <ViewContext.Provider value="desktop">
            <ValuesSection />
        </ViewContext.Provider>,
    );
}

function loadFrame(frame) {
    Object.defineProperty(frame.contentDocument, 'URL', {
        configurable: true,
        value: 'about:srcdoc',
    });
    class ResizeObserverStub {
        observe() {}
        disconnect() {}
    }
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
}

describe('ValuesSection', () => {
    it('exports the order and section catalogue contract', () => {
        expect(order).toBe(60);
        expect(sections).toEqual([
            { id: 'amount', title: 'Amount' },
            { id: 'token-icon', title: 'Token icon' },
            { id: 'address-text', title: 'Address text' },
            { id: 'chain-chip', title: 'Chain chip' },
            { id: 'chain-badge', title: 'Chain badge' },
            { id: 'asset-mark', title: 'Asset mark' },
            { id: 'tag', title: 'Tag' },
            { id: 'ellipsis-text', title: 'Ellipsis text' },
        ]);
    });

    it('renders every listed section with markup and all seven guidance fields', () => {
        const view = renderValues();

        for (const item of sections) {
            const section = view.container.querySelector(`#${item.id}`);
            expect(section).not.toBeNull();
            expect(within(section).getByRole('heading', { name: new RegExp(`^${item.title} `) }))
                .toBeTruthy();
            expect(within(section).getAllByRole('term').map((term) => term.textContent))
                .toEqual(GUIDANCE_TERMS);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
            expect(section.querySelector('pre code')).not.toBeNull();
            expect(within(section).getByTitle(/Desktop 1280px$/)).toBeTruthy();
        }
    });

    it('renders every value component inside its width frame without fetching', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected fetch'));
        const view = renderValues();
        const frames = view.getAllByTitle(/Desktop 1280px$/);
        expect(frames).toHaveLength(sections.length);

        for (const frame of frames) loadFrame(frame);

        await waitFor(() => {
            for (const [index, item] of sections.entries()) {
                const framed = frames[index].contentDocument.body.querySelector(
                    `[data-style-guide-component="${item.id}"]`,
                );
                expect(framed).not.toBeNull();
                COMPONENT_ASSERTIONS[item.id](framed);
            }
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('keeps amount before one linked token icon and name', async () => {
        const view = renderValues();
        const frame = within(view.container.querySelector('#amount'))
            .getByTitle(/Desktop 1280px$/);
        loadFrame(frame);

        await waitFor(() => {
            const value = frame.contentDocument.body.querySelector(
                '[data-style-guide-component="amount"]',
            );
            expect(value).not.toBeNull();
            expect(value.children[0].classList.contains('xe-amount')).toBe(true);
            expect(value.children[1].tagName).toBe('A');
            expect(value.children[1].querySelector('img')).not.toBeNull();
            expect(value.children[1].textContent).toContain('XCHAIN');
        });
    });
});
