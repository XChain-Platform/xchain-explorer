// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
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
import { Router } from '../../src/shell/Router.jsx';
import {
    StyleGuidePage,
    styleGuideGroups,
} from '../../src/style-guide/StyleGuidePage.jsx';

const productionSectionModules = import.meta.glob('../../src/style-guide/sections/*.jsx', {
    eager: true,
});

const fixtureModules = {
    './sections/LaterSection.jsx': {
        order: 20,
        sections: [{ id: 'later', title: 'Later section' }],
        default: () => <section id="later" data-testid="later-section">Later fixture</section>,
    },
    './sections/FirstSection.jsx': {
        order: 10,
        sections: [{ id: 'first', title: 'First section' }],
        default: () => <section id="first" data-testid="first-section">First fixture</section>,
    },
};

afterEach(() => {
    cleanup();
    window.history.replaceState(null, '', '/');
});

describe('StyleGuidePage', () => {
    it('is registered as the default /styleguide route and renders every section module', () => {
        window.history.replaceState(null, '', '/styleguide');
        const view = render(
            <Router config={{ defaultNetwork: 'testnet', legacyBase: '/legacy' }} />,
        );

        const heading = screen.getByRole('heading', { name: 'Style guide' });
        const pageHeader = heading.closest('header');
        expect(pageHeader).not.toBeNull();
        expect(within(pageHeader).getByText('XChain Explorer')).toBeTruthy();
        expect(screen.getByText(/The component catalogue for Explorer pages/)).toBeTruthy();
        expect(screen.getByText(/How to read each section:/)).toBeTruthy();

        for (const module of Object.values(productionSectionModules)) {
            for (const section of module.sections) {
                expect(view.container.querySelector(`section#${section.id}`), section.id)
                    .not.toBeNull();
            }
        }
    });

    it('shows the three preview widths and reads and writes the view query', () => {
        window.history.replaceState(null, '', '/styleguide?view=tablet');
        render(<StyleGuidePage sectionModules={fixtureModules} />);

        const viewBar = screen.getByRole('group', { name: 'Preview width' });
        const phone = within(viewBar).getByRole('button', { name: 'Phone 390px' });
        const tablet = within(viewBar).getByRole('button', { name: 'Tablet 768px' });
        const desktop = within(viewBar).getByRole('button', { name: 'Desktop 1280px' });

        expect(phone.getAttribute('aria-pressed')).toBe('false');
        expect(tablet.getAttribute('aria-pressed')).toBe('true');
        expect(desktop.getAttribute('aria-pressed')).toBe('false');

        fireEvent.click(phone);
        expect(new URL(window.location.href).searchParams.get('view')).toBe('phone');
        expect(phone.getAttribute('aria-pressed')).toBe('true');

        fireEvent.click(desktop);
        expect(new URL(window.location.href).searchParams.has('view')).toBe(false);
        expect(desktop.getAttribute('aria-pressed')).toBe('true');
    });

    it('builds the picker and linked index from fixture glob metadata in order', () => {
        const view = render(<StyleGuidePage sectionModules={fixtureModules} />);
        const groups = styleGuideGroups(fixtureModules);

        expect(screen.getByRole('button', { name: 'Desktop 1280px' })
            .getAttribute('aria-pressed')).toBe('true');
        expect(groups.map(({ order }) => order)).toEqual([10, 20]);
        expect(screen.getByTestId('first-section').compareDocumentPosition(
            screen.getByTestId('later-section'),
        ) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        const picker = screen.getByRole('combobox', { name: 'Jump to section' });
        expect(picker).toBeTruthy();
        const index = screen.getByRole('navigation', { name: 'Style guide sections' });
        const links = within(index).getAllByRole('link');
        expect(links.map((link) => link.textContent)).toEqual(['First section', 'Later section']);
        expect(links.map((link) => link.getAttribute('href'))).toEqual(['#first', '#later']);

        fireEvent.click(picker);
        fireEvent.click(screen.getByRole('option', { name: 'Later section' }));
        expect(window.location.hash).toBe('#later');
        expect(view.container.querySelector('#first')).not.toBeNull();
        expect(view.container.querySelector('#later')).not.toBeNull();
    });
});
