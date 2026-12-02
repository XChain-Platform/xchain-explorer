// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MorePanel } from '../../src/parts/MorePanel.jsx';

function SectionIcon(props) {
    return <svg {...props} />;
}

const items = [
    {
        id: 'sends',
        label: 'Sends',
        icon: SectionIcon,
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: SectionIcon,
    },
    {
        id: 'receives',
        label: 'Receives',
        icon: SectionIcon,
        group: 'activity',
        groupLabel: 'Activity',
        groupIcon: SectionIcon,
    },
    {
        id: 'mints',
        label: 'Mints',
        icon: SectionIcon,
        group: 'supply',
        groupLabel: 'Supply',
        groupIcon: SectionIcon,
    },
];

function renderPanel(props = {}) {
    return render(
        <MorePanel
            items={items}
            value="mints"
            counts={{ sends: 2, receives: 0, mints: 4 }}
            onChoose={() => {}}
            onClose={() => {}}
            {...props}
        />,
    );
}

afterEach(cleanup);

describe('MorePanel', () => {
    it('renders labeled groups, counts, and the marked current item', () => {
        const view = renderPanel();

        expect(view.getByRole('dialog', { name: 'All sections' })).toBeTruthy();
        expect(view.getByText('Activity')).toBeTruthy();
        expect(view.getByText('Supply')).toBeTruthy();
        expect(view.getByRole('button', { name: /Sends/ }).textContent).toContain('2');
        expect(view.getByRole('button', { name: /Receives/ }).className).toMatch(/dimmed/);
        expect(view.getByRole('button', { name: /Mints/ }).getAttribute('aria-current'))
            .toBe('page');
    });

    it('focuses and filters from the find box', () => {
        const view = renderPanel();
        const find = view.getByPlaceholderText('Find a section');

        expect(document.activeElement).toBe(find);
        fireEvent.change(find, { target: { value: 'se' } });

        expect(view.getByRole('button', { name: /Sends/ })).toBeTruthy();
        expect(view.queryByRole('button', { name: /Mints/ })).toBeNull();
        expect(view.queryByText('Supply')).toBeNull();
    });

    it('chooses the first match with Enter', () => {
        const onChoose = vi.fn();
        const view = renderPanel({ onChoose });
        const find = view.getByPlaceholderText('Find a section');

        fireEvent.change(find, { target: { value: 'se' } });
        fireEvent.keyDown(find, { key: 'Enter' });

        expect(onChoose).toHaveBeenCalledOnce();
        expect(onChoose).toHaveBeenCalledWith(items[0]);
    });

    it('closes with Escape and chooses a clicked item', () => {
        const onChoose = vi.fn();
        const onClose = vi.fn();
        const view = renderPanel({ onChoose, onClose });
        const sends = view.getByRole('button', { name: /Sends/ });

        fireEvent.keyDown(sends, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledOnce();

        fireEvent.click(sends);
        expect(onChoose).toHaveBeenCalledWith(items[0]);
    });
});
