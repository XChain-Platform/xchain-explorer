// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useState } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TabBar } from '../../src/parts/TabBar.jsx';
import { hiddenTabIds } from '../../src/parts/tabOverflow.js';

const tabs = [
    { id: 'overview', left: 0, width: 80 },
    { id: 'history', left: 80, width: 70 },
    { id: 'orders', left: 150, width: 90 },
];
const originalScrollIntoView = Element.prototype.scrollIntoView;

function setGeometry(view, stripWidth) {
    const tabElements = view.getAllByRole('tab');
    Object.defineProperty(tabElements[0].parentElement.parentElement, 'clientWidth', {
        configurable: true,
        value: stripWidth,
    });
    tabElements.forEach((tab, index) => {
        Object.defineProperties(tab, {
            offsetLeft: { configurable: true, value: tabs[index].left },
            offsetWidth: { configurable: true, value: tabs[index].width },
        });
    });
    fireEvent(window, new Event('resize'));
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    if (originalScrollIntoView) {
        Element.prototype.scrollIntoView = originalScrollIntoView;
    } else {
        delete Element.prototype.scrollIntoView;
    }
});

describe('hiddenTabIds', () => {
    it('returns no ids when all tabs fit', () => {
        expect(hiddenTabIds({ scrollLeft: 0, width: 240, tabs })).toEqual([]);
    });

    it('returns the clipped tail ids', () => {
        expect(hiddenTabIds({ scrollLeft: 0, width: 150, tabs })).toEqual(['orders']);
    });

    it('returns the clipped head ids after a scroll', () => {
        expect(hiddenTabIds({ scrollLeft: 80, width: 160, tabs })).toEqual(['overview']);
    });
});

describe('TabBar overflow', () => {
    it('marks each clipped edge for a fade without removing tabs', () => {
        const items = tabs.map(({ id }) => ({ id, label: id }));
        const view = render(<TabBar items={items} value="overview" />);
        const strip = view.getAllByRole('tab')[0].parentElement.parentElement;

        setGeometry(view, 150);
        expect(view.getAllByRole('tab')).toHaveLength(items.length);
        expect(strip.getAttribute('data-overflow-start')).toBe('false');
        expect(strip.getAttribute('data-overflow-end')).toBe('true');

        strip.scrollLeft = 80;
        setGeometry(view, 160);
        expect(strip.getAttribute('data-overflow-start')).toBe('true');
        expect(strip.getAttribute('data-overflow-end')).toBe('false');
    });

    it('selects and scrolls to a tab chosen from More', () => {
        const scrollIntoView = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        const items = tabs.map(({ id }) => ({ id, label: id[0].toUpperCase() + id.slice(1) }));

        function TestTabs() {
            const [value, setValue] = useState('overview');
            return <TabBar items={items} value={value} onChange={setValue} />;
        }

        const view = render(<TestTabs />);
        setGeometry(view, 150);
        const more = view.getByRole('button', { name: /More/ });
        fireEvent.click(more);
        fireEvent.click(view.getByRole('button', { name: 'Orders' }));

        expect(view.getByRole('tab', { name: 'Orders' }).getAttribute('aria-selected')).toBe('true');
        expect(more.getAttribute('aria-selected')).toBeNull();
        expect(scrollIntoView).toHaveBeenCalledWith({
            inline: 'center',
            block: 'nearest',
            behavior: 'smooth',
        });
        expect(scrollIntoView.mock.contexts.at(-1)).toBe(view.getByRole('tab', { name: 'Orders' }));
    });
});
