/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useState } from 'react';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TabBar } from '../../src/parts/TabBar.jsx';

const testDir = dirname(fileURLToPath(import.meta.url));
const originalScrollIntoView = Element.prototype.scrollIntoView;
const items = [
    { id: 'overview', label: 'Overview', group: 'summary', groupLabel: 'Summary' },
    { id: 'history', label: 'History', group: 'activity', groupLabel: 'Activity' },
    { id: 'orders', label: 'Orders', group: 'activity', groupLabel: 'Activity' },
];

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    if (originalScrollIntoView) {
        Element.prototype.scrollIntoView = originalScrollIntoView;
    } else {
        delete Element.prototype.scrollIntoView;
    }
});

describe('folder tabs', () => {
    it('keeps every tab in the strip and chooses any tab from More', () => {
        const scrollIntoView = vi.fn();
        const onChange = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });

        function TestTabs() {
            const [value, setValue] = useState('overview');
            const change = (nextValue) => {
                onChange(nextValue);
                setValue(nextValue);
            };
            return <TabBar items={items} value={value} onChange={change} />;
        }

        const view = render(<TestTabs />);
        expect(view.getAllByRole('tab')).toHaveLength(items.length);
        expect(scrollIntoView).toHaveBeenCalledWith({
            inline: 'center',
            block: 'nearest',
            behavior: 'auto',
        });

        fireEvent.click(view.getByRole('button', { name: /More/ }));
        const panel = view.getByRole('dialog', { name: 'All sections' });
        expect(within(panel).getAllByRole('button')).toHaveLength(items.length);
        fireEvent.click(within(panel).getByRole('button', { name: 'Orders' }));

        expect(onChange).toHaveBeenCalledWith('orders');
        expect(view.getByRole('tab', { name: 'Orders' }).getAttribute('aria-selected'))
            .toBe('true');
        expect(scrollIntoView).toHaveBeenCalledWith({
            inline: 'center',
            block: 'nearest',
            behavior: 'smooth',
        });
        expect(scrollIntoView.mock.contexts.at(-1))
            .toBe(view.getByRole('tab', { name: 'Orders' }));
    });

    it('keeps all four content-card corners rounded', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const panelRule = css.match(/^\.panel\s*\{[^}]+\}/m)?.[0] ?? '';

        expect(panelRule).toMatch(/border-radius:\s*var\(--xc-card-radius\)/);
        expect(panelRule).not.toMatch(/border-radius:\s*0/);
    });

    it('joins the active tab to the content card without a border seam', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const tabsWrapRule = css.match(/\.tabsWrap\s*\{[^}]+\}/)?.[0] ?? '';
        const seamRule = css.match(/\.tabsWrap\s*\+\s*\.panel\s*\{[^}]+\}/)?.[0] ?? '';

        expect(tabsWrapRule).toMatch(/position:\s*relative/);
        expect(tabsWrapRule).toMatch(/z-index:\s*1/);
        expect(seamRule).toMatch(/margin-top:\s*-1px/);
    });
});
