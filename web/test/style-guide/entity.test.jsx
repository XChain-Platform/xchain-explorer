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
import EntitySection, {
    order, sections,
} from '../../src/style-guide/sections/EntitySection.jsx';

const GUIDANCE_TERMS = [
    'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
];

const EXAMPLES = [
    { label: 'TokenHeader fixture', text: 'XChain', selector: 'h1' },
    { label: 'AddressHeader fixture', text: 'Address QR code', role: 'img' },
    { label: 'ActionDetails fixture', text: 'Transferred 125 XCHAIN from' },
    { label: 'Stage fixture', text: 'Published media', selector: 'h2' },
    { label: 'PublishedInfo fixture', text: 'Published information', selector: 'h2' },
];

afterEach(cleanup);

function activateFrame(frame) {
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
    class ResizeObserverStub {
        observe() {}
        disconnect() {}
    }
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    return frameDocument;
}

describe('entity style-guide sections', () => {
    it('exports the order 80 section catalogue', () => {
        expect(order).toBe(80);
        expect(sections).toEqual([
            { id: 'token-header', title: 'Token header' },
            { id: 'address-header', title: 'Address header' },
            { id: 'action-details', title: 'Action details' },
            { id: 'token-stage', title: 'Token Stage' },
            { id: 'published-info', title: 'Published info' },
        ]);
    });

    it('renders every listed id, title, and complete guidance block', () => {
        render(<EntitySection />);

        for (const { id, title } of sections) {
            const heading = screen.getByRole('heading', { level: 2, name: new RegExp(`^${title}`) });
            const section = heading.closest('section');
            expect(section.getAttribute('id')).toBe(id);
            expect(within(section).getAllByRole('term').map((term) => term.textContent))
                .toEqual(GUIDANCE_TERMS);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
            expect(within(section).getByText(/Measured/)).toBeTruthy();
            expect(within(section).getByText(/</, { selector: 'code' })).toBeTruthy();
        }
    });

    it('renders every real entity component inside a desktop frame', async () => {
        render(<EntitySection />);

        for (const example of EXAMPLES) {
            const frame = screen.getByTitle(`${example.label}, Desktop 1280px`);
            expect(frame.getAttribute('width')).toBe('1280');
            const body = activateFrame(frame).body;
            if (example.role) {
                expect(await within(body).findByRole(example.role, { name: example.text })).toBeTruthy();
            } else {
                expect(await within(body).findByText(example.text, {
                    exact: false,
                    selector: example.selector,
                })).toBeTruthy();
            }
        }
    });
});
