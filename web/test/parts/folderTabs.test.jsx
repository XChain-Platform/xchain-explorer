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

function TestIcon(props) {
    return <svg {...props} />;
}

function rect(left, right) {
    return { left, right, width: right - left, top: 0, bottom: 40, height: 40 };
}

function setTabGeometry(view, bounds, { overflowStart = false, overflowEnd = false } = {}) {
    const tabs = view.getAllByRole('tab');
    const strip = tabs[0].parentElement.parentElement;
    vi.spyOn(strip, 'getBoundingClientRect').mockReturnValue(rect(0, 300));
    tabs.forEach((tab, index) => {
        vi.spyOn(tab, 'getBoundingClientRect').mockReturnValue(rect(...bounds[index]));
    });
    strip.setAttribute('data-overflow-start', String(overflowStart));
    strip.setAttribute('data-overflow-end', String(overflowEnd));
    return { strip, tabs };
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

    it('renders a plain tablist without wallet segmented classes or imports', async () => {
        const view = render(<TabBar items={items} value="overview" />);
        const tablist = view.getByRole('tablist');
        const source = await readFile(join(testDir, '../../src/parts/TabBar.jsx'), 'utf8');

        expect([...tablist.classList].some((name) => name.includes('segment'))).toBe(false);
        expect(source).not.toContain('core/ui/Tabs');
    });

    it('keeps non-enumerable item icons in the All sections panel', () => {
        const iconItems = items.map((item) => {
            const iconItem = { ...item };
            Object.defineProperty(iconItem, 'icon', { value: TestIcon, enumerable: false });
            return iconItem;
        });
        const view = render(<TabBar items={iconItems} value="overview" />);

        fireEvent.click(view.getByRole('button', { name: /More/ }));
        const buttons = within(view.getByRole('dialog', { name: 'All sections' }))
            .getAllByRole('button');

        buttons.forEach((button) => expect(button.querySelector('svg')).not.toBeNull());
    });

    it('spaces tab icons from their labels', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const tabRule = css.match(
            /\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]\)\s*\{[^}]+\}/,
        )?.[0] ?? '';

        expect(tabRule).toMatch(/display:\s*inline-flex/);
        expect(tabRule).toMatch(/align-items:\s*center/);
        expect(tabRule).toMatch(/gap:\s*var\(--xc-space-2\)/);
    });

    it('keeps inactive tab fills clear of the card border', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const inactiveTabRule = css.match(
            /\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]:not\(\[aria-selected='true'\]\)\)\s*\{[^}]+\}/,
        )?.[0] ?? '';
        const selectedTabRule = css.match(
            /\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]\[aria-selected='true'\]\)\s*\{[^}]+\}/,
        )?.[0] ?? '';

        expect(inactiveTabRule).toMatch(/border-bottom:\s*1px solid transparent/);
        expect(inactiveTabRule).toMatch(/background-clip:\s*padding-box/);
        expect(selectedTabRule).toMatch(/margin-bottom:\s*-1px/);
    });

    it('preserves inactive tab background clipping on hover and focus', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const inactiveTabRule = css.match(
            /\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]:not\(\[aria-selected='true'\]\)\)\s*\{[^}]+\}/,
        )?.[0] ?? '';
        const inactiveInteractionRule = css.match(
            /\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]:not\(\[aria-selected='true'\]\):hover\)\s*,\s*\.tabs:global\(\[role='tablist'\]\)\s*>\s*:global\(\[role='tab'\]:not\(\[aria-selected='true'\]\):focus-visible\)\s*\{[^}]+\}/,
        )?.[0] ?? '';

        expect(inactiveInteractionRule).toMatch(/background-color:\s*var\(--xc-bg-muted\)/);
        expect(inactiveInteractionRule).not.toMatch(/\bbackground\s*:/);
        expect(inactiveTabRule).toMatch(/background-clip:\s*padding-box/);
    });

    it('renders the More control as an icon-only accessible button', () => {
        const view = render(<TabBar items={items} value="overview" />);
        const button = view.getByRole('button', { name: 'More' });

        expect(button.getAttribute('title')).toBe('More tabs');
        expect(button.querySelector('svg')).not.toBeNull();
        expect(button.textContent).toBe('');
    });

    it('sizes and positions the More button above the card border', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const moreButtonRule = css.match(/^\.moreButton\s*\{[^}]+\}/m)?.[0] ?? '';

        expect(moreButtonRule).toMatch(/display:\s*inline-grid/);
        expect(moreButtonRule).toMatch(/place-items:\s*center/);
        expect(moreButtonRule).toMatch(/flex:\s*0 0 auto/);
        expect(moreButtonRule).toMatch(/width:\s*36px/);
        expect(moreButtonRule).toMatch(/height:\s*34px/);
        expect(moreButtonRule).toMatch(/margin:\s*0 0 4px 12px/);
        expect(moreButtonRule).toMatch(/padding:\s*0/);
        expect(moreButtonRule).toMatch(/border:\s*1px solid var\(--xc-border\)/);
        expect(moreButtonRule).toMatch(/border-radius:\s*var\(--xc-radius-md\)/);
        expect(moreButtonRule).toMatch(/background-color:\s*var\(--xc-card-bg\)/);
        expect(moreButtonRule).toMatch(/color:\s*var\(--xc-text\)/);
        expect(moreButtonRule).not.toMatch(/^\s*font(?:-[a-z-]+)?\s*:/m);
    });

    it('aligns the More button to the right edge of the cards', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const moreButtonRule = css.match(/^\.moreButton\s*\{[^}]+\}/m)?.[0] ?? '';

        expect(moreButtonRule).toMatch(/margin:\s*0 0 4px 12px/);
    });

    it('uses a longhand fill for More button hover and focus', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const moreButtonInteractionRule = css.match(
            /^\.moreButton:hover\s*,\s*\.moreButton:focus-visible\s*\{[^}]+\}/m,
        )?.[0] ?? '';

        expect(moreButtonInteractionRule).toMatch(/background-color:\s*var\(--xc-bg-muted\)/);
        expect(moreButtonInteractionRule).toMatch(/border-color:\s*var\(--xc-text-muted\)/);
        expect(moreButtonInteractionRule).not.toMatch(/\bbackground\s*:/);
    });

    it('selects and focuses the next tab with ArrowRight', () => {
        function TestTabs() {
            const [value, setValue] = useState('overview');
            return <TabBar items={items} value={value} onChange={setValue} />;
        }

        const view = render(<TestTabs />);
        fireEvent.keyDown(view.getByRole('tab', { name: 'Overview' }), { key: 'ArrowRight' });

        const history = view.getByRole('tab', { name: 'History' });
        expect(history.getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(history);
    });

    it('selects and focuses the last tab with End', () => {
        function TestTabs() {
            const [value, setValue] = useState('overview');
            return <TabBar items={items} value={value} onChange={setValue} />;
        }

        const view = render(<TestTabs />);
        fireEvent.keyDown(view.getByRole('tab', { name: 'Overview' }), { key: 'End' });

        const orders = view.getByRole('tab', { name: 'Orders' });
        expect(orders.getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(orders);
    });

    it('does not scroll when a clicked tab is fully visible without fades', () => {
        const scrollIntoView = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        const view = render(<TabBar items={items} value="overview" />);
        setTabGeometry(view, [[0, 90], [90, 180], [180, 270]]);

        fireEvent.click(view.getByRole('tab', { name: 'History' }));

        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('centers a clicked tab that overlaps a visible edge fade', () => {
        const scrollIntoView = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        const view = render(<TabBar items={items} value="overview" />);
        setTabGeometry(view, [[0, 90], [90, 180], [252, 282]], { overflowEnd: true });

        fireEvent.click(view.getByRole('tab', { name: 'Orders' }));

        expect(scrollIntoView).toHaveBeenCalledWith({
            inline: 'center',
            block: 'nearest',
            behavior: 'smooth',
        });
    });

    it('centers a fully visible tab chosen from More', () => {
        const scrollIntoView = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollIntoView', {
            configurable: true,
            value: scrollIntoView,
        });
        const view = render(<TabBar items={items} value="overview" />);
        setTabGeometry(view, [[0, 90], [90, 180], [180, 270]]);

        fireEvent.click(view.getByRole('button', { name: /More/ }));
        fireEvent.click(within(view.getByRole('dialog', { name: 'All sections' }))
            .getByRole('button', { name: 'Orders' }));

        expect(scrollIntoView).toHaveBeenCalledWith({
            inline: 'center',
            block: 'nearest',
            behavior: 'smooth',
        });
    });

    it('keeps all four content-card corners rounded', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const panelRule = css.match(/^\.panel\s*\{[^}]+\}/m)?.[0] ?? '';

        expect(panelRule).toMatch(/border-radius:\s*var\(--xc-card-radius\)/);
        expect(panelRule).not.toMatch(/border-radius:\s*0/);
    });

    it('marks the wrapper only when the first tab is active at the strip start', () => {
        function TestTabs() {
            const [value, setValue] = useState('overview');
            return <TabBar items={items} value={value} onChange={setValue} />;
        }

        const view = render(<TestTabs />);
        const wrapper = view.getByRole('tablist').closest('[data-first-active]');

        expect(wrapper?.getAttribute('data-first-active')).toBe('true');
        fireEvent.click(view.getByRole('tab', { name: 'History' }));
        expect(wrapper?.getAttribute('data-first-active')).toBe('false');
    });

    it('squares the content card top-left corner for the first active tab', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        const firstActiveRule = css.match(
            /\.tabsWrap\[data-first-active='true'\]\s*\+\s*\.panel\s*\{[^}]+\}/,
        )?.[0] ?? '';

        expect(firstActiveRule).toMatch(/border-top-left-radius:\s*0/);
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
