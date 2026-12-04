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
import {
    DEFAULT_VIEW,
    fitScale,
    readViewFromUrl,
    VIEWS,
    ViewContext,
    writeViewToUrl,
} from '../../src/style-guide/frames.jsx';
import { Guidance, LiveExample, Section } from '../../src/style-guide/kit.jsx';

afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
});

describe('style guide kit', () => {
    it.each([
        [1280, 1000, 0.78125],
        [390, 1000, 1],
        [390, 0, 1],
        [390, -1, 1],
    ])('fits a %ipx view into %ipx at scale %s', (viewWidth, availableWidth, expected) => {
        expect(fitScale(viewWidth, availableWidth)).toBe(expected);
    });

    it('defines the phone, tablet, and desktop views', () => {
        expect(VIEWS).toEqual({
            phone: { id: 'phone', label: 'Phone', width: 390, note: 'phone' },
            tablet: { id: 'tablet', label: 'Tablet', width: 768, note: 'tablet' },
            desktop: { id: 'desktop', label: 'Desktop', width: 1280, note: 'desktop' },
        });
        expect(DEFAULT_VIEW).toBe('desktop');
    });

    it('reads and writes the selected view in the URL', () => {
        expect(readViewFromUrl('?view=phone')).toBe('phone');
        expect(readViewFromUrl('?view=tablet')).toBe('tablet');
        expect(readViewFromUrl('?view=unknown')).toBe('desktop');
        expect(readViewFromUrl('')).toBe('desktop');

        window.history.replaceState({ retained: true }, '', '/styleguide?topic=buttons');
        writeViewToUrl('tablet');
        expect(window.location.pathname).toBe('/styleguide');
        expect(window.location.search).toBe('?topic=buttons&view=tablet');
        expect(window.history.state).toEqual({ retained: true });

        writeViewToUrl('desktop');
        expect(window.location.search).toBe('?topic=buttons');
    });

    it('renders a section and every guidance field', () => {
        render(
            <Section id="buttons" title="Buttons" tag="Canonical" kicker="Choose one action.">
                <Guidance
                    what="A button"
                    when="For an action"
                    whenNot="For navigation"
                    sizing="Fit the label"
                    variants="Primary and quiet"
                    doRule="Use verbs"
                    dontRule="Do not wrap"
                />
            </Section>,
        );

        const section = screen.getByRole('heading', { name: 'Buttons (Canonical)' }).closest('section');
        expect(section.getAttribute('id')).toBe('buttons');
        expect(within(section).getByText('Choose one action.')).toBeTruthy();

        const terms = within(section).getAllByRole('term');
        const definitions = within(section).getAllByRole('definition');
        expect(terms.map((term) => term.textContent)).toEqual([
            'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
        ]);
        expect(definitions.map((definition) => definition.textContent)).toEqual([
            'A button',
            'For an action',
            'For navigation',
            'Fit the label',
            'Primary and quiet',
            'Use verbs',
            'Do not wrap',
        ]);
    });

    it('renders a live example inside the chosen-width iframe', async () => {
        document.documentElement.dataset.xcTheme = 'dark';
        render(
            <ViewContext.Provider value="tablet">
                <LiveExample label="Explorer card">
                    <button type="button">Framed action</button>
                </LiveExample>
            </ViewContext.Provider>,
        );

        const frame = screen.getByTitle('Explorer card, Tablet 768px');
        const frameDocument = frame.contentDocument;
        Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
        class ResizeObserverStub {
            observe() {}
            disconnect() {}
        }
        frame.contentWindow.ResizeObserver = ResizeObserverStub;
        fireEvent.load(frame);

        expect(frame.getAttribute('width')).toBe('768');
        expect(frame.style.width).toBe('768px');
        expect(frameDocument.documentElement.dataset.xcTheme).toBe('dark');
        expect(await within(frameDocument.body).findByRole('button', { name: 'Framed action' })).toBeTruthy();
    });
});
