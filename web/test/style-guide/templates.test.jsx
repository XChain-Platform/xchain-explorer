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
    cleanup, fireEvent, render, screen, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import TemplatesSection, {
    order,
    sections,
} from '../../src/style-guide/sections/TemplatesSection.jsx';

afterEach(cleanup);

class ResizeObserverStub {
    observe() {}
    disconnect() {}
}

function loadFrame(frame) {
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    return frameDocument;
}

describe('page template style-guide sections', () => {
    it('exports the order and linked section metadata', () => {
        expect(order).toBe(20);
        expect(sections).toEqual([
            { id: 'list-page', title: 'List page' },
            { id: 'detail-page', title: 'Detail page' },
            { id: 'static-page', title: 'Static page' },
        ]);
    });

    it('renders every section with all seven guidance fields', () => {
        render(<TemplatesSection />);

        for (const { id, title } of sections) {
            const section = screen.getByRole('heading', { name: new RegExp(`^${title}`) })
                .closest('section');
            expect(section.getAttribute('id')).toBe(id);
            expect(within(section).getAllByRole('term').map((term) => term.textContent)).toEqual([
                'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
            ]);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
            expect(within(section).getByText(/Every routed page uses exactly one template/))
                .toBeTruthy();
        }
    });

    it('renders every real template with fixture data in all three width frames', async () => {
        render(<TemplatesSection />);

        const examples = [
            { label: 'List page template', heading: 'Recent activity' },
            { label: 'Detail page template', heading: 'Fixture transaction' },
            { label: 'Static page template', heading: 'Fixture documentation' },
        ];

        for (const { label, heading } of examples) {
            const triptychFrames = screen.getAllByTitle(
                new RegExp(`^${label}, (Phone|Tablet|Desktop)`),
            );
            expect(triptychFrames.map((frame) => frame.getAttribute('width'))).toEqual([
                '390', '768', '1280',
            ]);
            for (const triptychFrame of triptychFrames) {
                const triptychDocument = loadFrame(triptychFrame);
                const view = triptychFrame.title.match(/(Phone|Tablet|Desktop) (\d+)px$/);
                const liveFrame = await within(triptychDocument.body).findByTitle(
                    `${label}, ${view[1]} ${view[2]}px`,
                );
                expect(within(triptychDocument.body).getByText(label)).toBeTruthy();
                expect(liveFrame.getAttribute('width')).toBe(view[2]);

                const liveDocument = loadFrame(liveFrame);
                expect(await within(liveDocument.body).findByRole('heading', { name: heading }))
                    .toBeTruthy();
            }
        }
    });
});
