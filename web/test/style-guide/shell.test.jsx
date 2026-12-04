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
    cleanup, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ShellSection, {
    order, sections,
} from '../../src/style-guide/sections/ShellSection.jsx';

const guidanceTerms = [
    'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
];

const requiredTaskMenus = [
    { label: 'Blockchain', group: 'Token Lifecycle' },
    { label: 'Trade', group: 'Orders' },
    { label: 'Network', group: 'Validators & Consensus' },
    { label: 'Developers', group: 'Smart Contracts' },
];

class ResizeObserverStub {
    observe() {}
    disconnect() {}
}

async function loadFrame(label) {
    const frame = screen.getByTitle(`${label}, Desktop 1280px`);
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', {
        configurable: true,
        value: 'about:srcdoc',
    });
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    await waitFor(() => expect(frameDocument.body.childElementCount).toBeGreaterThan(0));
    return within(frameDocument.body);
}

afterEach(cleanup);

describe('shell style-guide sections', () => {
    it('exports order 30 and renders every declared section', () => {
        expect(order).toBe(30);
        expect(sections).toEqual([
            { id: 'app-header', title: 'App header' },
            { id: 'phone-task-menu', title: 'Phone task menu' },
            { id: 'footer', title: 'Footer' },
            { id: 'page-header', title: 'Page header' },
        ]);

        render(<ShellSection />);

        sections.forEach(({ id, title }) => {
            const heading = screen.getByRole('heading', { name: new RegExp(`^${title}`) });
            expect(heading.closest('section').getAttribute('id')).toBe(id);
        });
    });

    it('gives every section all seven guidance fields', () => {
        render(<ShellSection />);

        sections.forEach(({ id }) => {
            const section = document.getElementById(id);
            expect(within(section).getAllByRole('term').map((term) => term.textContent))
                .toEqual(guidanceTerms);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
        });
    });

    it('renders the app header states inside width frames', async () => {
        render(<ShellSection />);

        const menu = await loadFrame('App header, task menu open');
        expect(menu.getByRole('img', { name: 'XChain Explorer' })).toBeTruthy();
        requiredTaskMenus.forEach(({ label }) => {
            expect(menu.getByRole('button', { name: label }).querySelector('svg')).toBeTruthy();
        });
        const about = menu.getByRole('link', { name: 'About' });
        expect(about.querySelector('svg')).toBeTruthy();

        for (const { label, group } of requiredTaskMenus) {
            const trigger = menu.getByRole('button', { name: label });
            if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
            await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('true'));

            const panel = trigger.ownerDocument.getElementById(
                trigger.getAttribute('aria-controls'),
            );
            const dropdown = within(panel);
            expect(dropdown.getByRole('heading', { name: 'Start here' })).toBeTruthy();
            expect(dropdown.getByRole('heading', { name: group })).toBeTruthy();
            dropdown.getAllByRole('heading').forEach((heading) => {
                expect(heading.querySelector('svg'), `${label}: ${heading.textContent}`)
                    .toBeTruthy();
            });
            dropdown.getAllByRole('link').forEach((link) => {
                expect(link.querySelector('svg'), `${label}: ${link.textContent}`).toBeTruthy();
            });
        }

        const search = await loadFrame('App header, search suggestions open');
        await waitFor(() => expect(search.getByRole('combobox').getAttribute('aria-expanded'))
            .toBe('true'));
        expect(search.getByRole('listbox', { name: 'Search suggestions' })).toBeTruthy();

        const settings = await loadFrame('App header, settings open');
        expect(await settings.findByRole('dialog', { name: 'Settings' })).toBeTruthy();
    });

    it('renders the phone menu and footer inside width frames', async () => {
        render(<ShellSection />);

        const phoneMenu = await loadFrame('Phone task menu');
        expect(phoneMenu.getByRole('heading', { name: 'Blockchain' })).toBeTruthy();
        expect(phoneMenu.getByRole('link', { name: 'About' })).toBeTruthy();

        const footer = await loadFrame('Explorer footer');
        expect(footer.getByRole('contentinfo')).toBeTruthy();
        expect(footer.getByRole('heading', { name: 'Explorer' })).toBeTruthy();
    });

    it('renders HeaderLine with and without an action inside width frames', async () => {
        render(<ShellSection />);

        const plain = await loadFrame('Page header without an action');
        expect(plain.getByRole('heading', { name: 'Transactions' })).toBeTruthy();
        expect(plain.queryByRole('button')).toBeNull();

        const actionable = await loadFrame('Page header with an action');
        expect(actionable.getByRole('heading', { name: 'Transactions' })).toBeTruthy();
        expect(actionable.getByRole('button', { name: 'Export' })).toBeTruthy();
    });
});
