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
import LayoutSection, {
    order, sections,
} from '../../src/style-guide/sections/LayoutSection.jsx';

afterEach(cleanup);

const expectedSections = [
    { id: 'card', title: 'Card' },
    { id: 'panel', title: 'Panel' },
    { id: 'stat-card', title: 'Stat card' },
    { id: 'tab-bar', title: 'Tab bar' },
    { id: 'more-panel', title: 'More panel' },
    { id: 'sheet-rows', title: 'Sheet rows' },
];

function loadFrame(frame) {
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
    class ResizeObserverStub {
        observe() {}
        disconnect() {}
    }
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    return frameDocument.body;
}

describe('layout style-guide section', () => {
    it('exports order 40 and the section index contract', () => {
        expect(order).toBe(40);
        expect(sections).toEqual(expectedSections);
    });

    it('renders every indexed id and title with all seven guidance fields', () => {
        render(<LayoutSection />);

        for (const entry of expectedSections) {
            const heading = screen.getByRole('heading', {
                name: new RegExp(`^${entry.title} \\(CANONICAL`),
            });
            const section = heading.closest('section');
            expect(section?.id).toBe(entry.id);
            expect(within(section).getAllByRole('term').map((term) => term.textContent)).toEqual([
                'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
            ]);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
        }
    });

    it('renders each real layout component inside its width frame', async () => {
        render(<LayoutSection />);

        const cardBody = loadFrame(screen.getByTitle('Card variants, Desktop 1280px'));
        expect(await within(cardBody).findByRole('heading', { name: 'Details' })).toBeTruthy();

        const panelBody = loadFrame(screen.getByTitle('Panel variants, Desktop 1280px'));
        expect(await within(panelBody).findAllByRole('tabpanel')).toHaveLength(2);

        const statBody = loadFrame(screen.getByTitle('Stat card variants, Desktop 1280px'));
        expect(await within(statBody).findByText('1,234,567')).toBeTruthy();

        const tabsBody = loadFrame(screen.getByTitle('Tab bar states, Desktop 1280px'));
        const tabs = await within(tabsBody).findAllByRole('tab');
        expect(tabs).toHaveLength(3);
        expect(tabs[0].getAttribute('aria-selected')).toBe('true');
        expect(tabs[1].getAttribute('aria-selected')).toBe('false');
        expect(tabs.every((tab) => tab.querySelector('svg'))).toBe(true);

        const moreBody = loadFrame(screen.getByTitle('More panel variants, Desktop 1280px'));
        expect(await within(moreBody).findByRole('dialog', { name: 'All sections' })).toBeTruthy();
        expect(within(moreBody).getByRole('button', { name: /Overview/ })
            .getAttribute('aria-current')).toBe('page');

        const sheetBody = loadFrame(screen.getByTitle('Sheet row variants, Desktop 1280px'));
        expect((await within(sheetBody).findAllByRole('term'))
            .map((term) => term.textContent)).toContain('Network');
        expect(within(sheetBody).getAllByRole('definition')
            .map((definition) => definition.textContent)).toContain('XChain testnet');
    });
});
