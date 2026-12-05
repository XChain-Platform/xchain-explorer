// Copyright © 2025–2026 Dankest, LLC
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
import StatesSection, {
    order, sections,
} from '../../src/style-guide/sections/StatesSection.jsx';
import explorerRules from '../../src/style-guide/explorerRules.json';

const guidanceTerms = ['What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't"];

const examples = [
    ['PageState: loading', 'page-state-loading'],
    ['PageState: record not found', 'page-state-not-found'],
    ['PageState: error', 'page-state-error'],
    ['PageState: rate limit', 'page-state-rate-limit'],
    ['NotFound: unknown site route', 'site-page-not-found'],
    ['EmptyState: actions', 'empty-state'],
    ['StatusMessage: every variant', 'status-messages'],
];

afterEach(cleanup);

async function loadExample(label, exampleId) {
    const frame = screen.getByTitle(`${label}, Desktop 1280px`);
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
    class ResizeObserverStub {
        observe() {}
        disconnect() {}
    }
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    await waitFor(() => {
        expect(frameDocument.body.querySelector(`[data-state-example="${exampleId}"]`)).not.toBeNull();
    });
    return frameDocument.body;
}

describe('StatesSection', () => {
    it('exports the order and section index expected by the style guide glob', () => {
        expect(order).toBe(70);
        expect(sections).toEqual([
            { id: 'page-states', title: 'Page states' },
            { id: 'site-page-not-found', title: 'Site page not found' },
            { id: 'empty-state', title: 'Empty state' },
            { id: 'status-messages', title: 'Status messages' },
        ]);
    });

    it('renders every indexed section with complete guidance and canonical markup', () => {
        const view = render(<StatesSection />);

        for (const { id, title } of sections) {
            const section = view.container.querySelector(`section#${id}`);
            expect(section).not.toBeNull();
            expect(within(section).getByRole('heading', { level: 2 }).textContent).toContain(title);
            expect(within(section).getAllByRole('term').map((term) => term.textContent))
                .toEqual(guidanceTerms);
            expect(within(section).getAllByRole('definition')).toHaveLength(7);
            expect(section.querySelector('pre code')?.textContent.trim()).not.toBe('');
        }
    });

    it('quotes each applicable measured sizing rule', () => {
        const view = render(<StatesSection />);
        const measured = Object.fromEntries(explorerRules.rules.map((rule) => [rule.id, rule.value]));
        const expected = {
            'page-states': ['heading-font-size-page-title', 'button-radius-variants'],
            'site-page-not-found': ['heading-font-size-page-title', 'button-radius-variants'],
            'empty-state': ['heading-font-size-content-title', 'button-radius-variants'],
        };

        for (const [sectionId, ruleIds] of Object.entries(expected)) {
            const sizing = view.container.querySelector(
                `section#${sectionId} dt:nth-of-type(4) + dd`,
            );
            for (const ruleId of ruleIds) expect(sizing.textContent).toContain(measured[ruleId]);
        }
    });

    it('renders every required state component inside the selected-width frame', async () => {
        render(<StatesSection />);

        const bodies = new Map();
        for (const [label, exampleId] of examples) {
            bodies.set(exampleId, await loadExample(label, exampleId));
        }

        expect(within(bodies.get('page-state-loading')).getByLabelText('Loading page')).toBeTruthy();

        const missing = within(bodies.get('page-state-not-found'));
        expect(missing.getByText('The requested record does not exist on this chain.')).toBeTruthy();
        expect(missing.getByRole('link', { name: 'Go to the home page' })).toBeTruthy();
        expect(missing.getByRole('link', { name: 'Search the explorer' })).toBeTruthy();

        expect(within(bodies.get('page-state-error')).getByRole('button', { name: 'Try again' }))
            .toBeTruthy();
        expect(within(bodies.get('page-state-rate-limit')).getByText('Try again in 30 seconds.'))
            .toBeTruthy();

        const siteMissing = within(bodies.get('site-page-not-found'));
        expect(siteMissing.getByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
        expect(siteMissing.getByRole('link', { name: 'Go to the home page' })).toBeTruthy();
        expect(siteMissing.getByRole('link', { name: 'Search the explorer' })).toBeTruthy();
        expect(siteMissing.getByRole('search', { name: 'Search this page' })).toBeTruthy();
        for (const page of ['Tokens', 'Actions', 'Markets', 'Validators']) {
            expect(siteMissing.getByRole('link', { name: page }).getAttribute('href'))
                .toBe(`/testnet/${page.toLowerCase()}`);
        }

        const empty = within(bodies.get('empty-state'));
        expect(empty.getByText('No transactions found')).toBeTruthy();
        expect(empty.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
        expect(empty.getByRole('button', { name: 'Refresh' })).toBeTruthy();

        for (const variant of [
            'status', 'info', 'note', 'warning', 'error', 'success', 'danger', 'critical',
        ]) {
            expect(within(bodies.get('status-messages')).getByTestId(`status-message-${variant}`))
                .toBeTruthy();
        }
    });
});
