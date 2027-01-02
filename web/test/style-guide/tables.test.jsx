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
    cleanup, fireEvent, render, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import TablesSection, {
    order, sections,
} from '../../src/style-guide/sections/TablesSection.jsx';

afterEach(cleanup);

const guidanceTerms = ['What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't"];

class ResizeObserverStub {
    observe() {}
    disconnect() {}
}

async function loadFrame(frame) {
    Object.defineProperty(frame.contentDocument, 'URL', {
        configurable: true,
        value: 'about:srcdoc',
    });
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    await waitFor(() => expect(frame.contentDocument.body.dataset.sgReady).toBe('1'));
    return frame.contentDocument.body;
}

describe('tables style guide section', () => {
    it('exports the XS40 catalogue contract', () => {
        expect(order).toBe(50);
        expect(sections).toEqual([
            { id: 'data-table', title: 'Data table' },
            { id: 'paging-bar', title: 'Paging bar' },
            { id: 'list-tab', title: 'List tab' },
            { id: 'cell-renderers', title: 'Cell renderers' },
            { id: 'view-button', title: 'View button' },
        ]);
    });

    it('renders every section with all seven guidance fields and a width frame', () => {
        const view = render(<TablesSection />);

        for (const entry of sections) {
            const section = view.container.querySelector(`#${entry.id}`);
            expect(section).not.toBeNull();
            expect(within(section).getByRole('heading').textContent).toContain(entry.title);
            expect(within(section).getAllByRole('term').map((term) => term.textContent))
                .toEqual(guidanceTerms);
            expect(within(section).getAllByRole('definition')).toHaveLength(guidanceTerms.length);
            expect(section.querySelector('iframe')).not.toBeNull();
        }
    });

    it('renders every listed component and renderer inside its frame', async () => {
        const view = render(<TablesSection />);
        const frames = [...view.container.querySelectorAll('iframe')];
        expect(frames).toHaveLength(sections.length);

        const bodies = new Map();
        for (let index = 0; index < sections.length; index += 1) {
            const body = await loadFrame(frames[index]);
            const id = sections[index].id;
            expect(body.querySelector(`[data-style-guide-component="${id}"]`)).not.toBeNull();
            bodies.set(id, body);
        }

        expect(within(bodies.get('data-table')).getByRole('table', { name: 'Recent actions' }))
            .toBeTruthy();

        const paging = within(bodies.get('paging-bar'));
        expect(paging.getByText('Page 1,200 of 21,325')).toBeTruthy();
        expect(bodies.get('paging-bar').querySelectorAll('nav button')).toHaveLength(4);
        const pageSizeSelect = bodies.get('paging-bar').querySelector('[role="combobox"]');
        expect(pageSizeSelect).not.toBeNull();
        const choices = [...bodies.get('paging-bar').querySelectorAll('[data-label]')];
        expect(choices.map((option) => Number(option.dataset.label)))
            .toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);

        expect(within(bodies.get('list-tab')).getByRole('table')).toBeTruthy();

        const rendererCells = [...bodies.get('cell-renderers').querySelectorAll('tbody td')];
        expect(rendererCells).toHaveLength(12);

        const block = within(rendererCells[0]).getByRole('link', { name: '1,234,567' });
        expect(block.getAttribute('href')).toBe('/TBTC/block/1234567');
        expect(rendererCells[1].querySelector('time').getAttribute('title'))
            .toBe('2024-01-01 00:00 UTC');
        expect(rendererCells[2].textContent).toBe('SEND');
        expect(rendererCells[3].querySelector('[data-fit-sentence]').getAttribute('title'))
            .toBe('tb1qsurce000000000000000000000000000000000 sent 25 XCHAIN to tb1qdestnatn000000000000000000000000000000');

        const address = within(rendererCells[4]).getByRole('link');
        expect(address.getAttribute('href'))
            .toBe('/TBTC/address/tb1qacdefghjklmnpqrstuvwxyz02345678');
        expect(address.getAttribute('title')).toBe('tb1qacdefghjklmnpqrstuvwxyz02345678');

        const contract = within(rendererCells[5]).getByRole('link', { name: '89' });
        expect(contract.getAttribute('href')).toBe('/TBTC/contract/89');
        const token = within(rendererCells[6]).getByRole('link', { name: 'XCHAIN' });
        expect(token.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(rendererCells[7].textContent).toBe('12,345.67');
        expect(rendererCells[8].textContent).toBe('4,321');
        expect(rendererCells[9].textContent).toBe('Fixture value');

        const rendererView = within(rendererCells[10])
            .getByRole('link', { name: 'View action 567' });
        expect(rendererView.getAttribute('href')).toBe('/TBTC/action/567');
        expect(within(rendererCells[11]).getByTitle('Max supply locked')).toBeTruthy();

        const viewLink = within(bodies.get('view-button'))
            .getByRole('link', { name: 'View action 567' });
        expect(viewLink.textContent).toBe('View');
        expect(viewLink.getAttribute('href')).toBe('/TBTC/action/567');
    });
});
