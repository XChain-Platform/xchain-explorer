// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Card } from '../../src/parts/Card.jsx';
import { ChainChip } from '../../src/parts/ChainChip.jsx';
import { DataTable } from '../../src/parts/DataTable.jsx';
import { HeaderLine } from '../../src/parts/HeaderLine.jsx';
import { Panel } from '../../src/parts/Panel.jsx';
import { SheetRows } from '../../src/parts/SheetRows.jsx';
import { StatCard } from '../../src/parts/StatCard.jsx';
import { TabBar } from '../../src/parts/TabBar.jsx';
import { Tag } from '../../src/parts/Tag.jsx';
import { ago, amt, date, int, short } from '../../src/parts/format.js';

const testDir = dirname(fileURLToPath(import.meta.url));

afterEach(cleanup);

describe('TabBar', () => {
    const items = [
        { id: 'overview', label: 'Overview', count: 19 },
        { id: 'empty', label: 'Empty', count: 0 },
        { id: 'fees', label: 'Fees', count: 12 },
        { id: 'orders', label: 'Orders', count: 4 },
    ];

    it('never renders a digit in a tab label and dims a zero tab', () => {
        const view = render(
            <TabBar items={items} value="overview" onChange={() => {}} visible={2} />,
        );

        const tabs = view.getAllByRole('tab');
        expect(tabs.map((tab) => tab.textContent).join(' ')).not.toMatch(/\d/);
        expect(view.getByRole('tab', { name: 'Empty' }).querySelector('[class*="dimmed"]'))
            .toBeTruthy();
    });

    it('opens More and lists every tab without counts', () => {
        const onChange = vi.fn();
        const view = render(
            <TabBar items={items} value="overview" onChange={onChange} visible={2} />,
        );

        fireEvent.click(view.getByRole('button', { name: /More/ }));
        const panel = view.getByRole('dialog', { name: 'All sections' });
        expect(within(panel).getByRole('button', { name: 'Overview' })).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'Empty' })).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'Fees' })).toBeTruthy();
        expect(within(panel).getByRole('button', { name: 'Orders' })).toBeTruthy();
        expect(panel.textContent).not.toMatch(/\d/);

        fireEvent.click(within(panel).getByRole('button', { name: 'Fees' }));
        expect(onChange).toHaveBeenCalledWith('fees');
        expect(view.queryByRole('dialog')).toBeNull();
    });

    it('keeps the kit tab keyboard behavior', () => {
        const onChange = vi.fn();
        const view = render(
            <TabBar items={items.slice(0, 2)} value="overview" onChange={onChange} />,
        );

        fireEvent.keyDown(view.getByRole('tab', { name: 'Overview' }), { key: 'ArrowRight' });
        expect(onChange).toHaveBeenCalledWith('empty');
        expect(document.activeElement).toBe(view.getByRole('tab', { name: 'Empty' }));
    });
});

describe('shared page parts', () => {
    it('renders the header, cards, sheet, panel, tags, and numeric table', () => {
        const descriptor = {
            id: 'bitcoin-testnet',
            coin: 'TBTC',
            color: 'var(--xc-warning)',
            displayName: 'Bitcoin Testnet',
        };
        const view = render(
            <>
                <HeaderLine
                    title="Velvet Duck"
                    tags={[<Tag key="valid" ok>Valid</Tag>]}
                    sub="VELVETDUCK"
                />
                <Card title="Details">
                    <SheetRows rows={[["Owner", "tb1-owner"], ["Supply", "1,000"]]} />
                </Card>
                <StatCard label="Actions" value="124,161" sub="Across three chains" />
                <Panel headLeft="History" headRight="2 records">
                    <DataTable
                        columns={[{ key: 'name', label: 'Name' }, { key: 'amount', label: 'Amount', numeric: true }]}
                        rows={[{ id: 'one', name: 'Mint', amount: '1,000' }]}
                    />
                </Panel>
                <ChainChip descriptor={descriptor} label="BTC" />
            </>,
        );

        expect(view.getByRole('heading', { level: 1, name: /Velvet Duck/ })).toBeTruthy();
        expect(view.getByText('tb1-owner')).toBeTruthy();
        expect(view.getByRole('tabpanel')).toBeTruthy();
        expect(view.getByRole('cell', { name: '1,000' }).className).toMatch(/numeric/);
        expect(view.getByText('BTC')).toBeTruthy();
    });

    it('uses no literal CSS colors', async () => {
        const css = await readFile(join(testDir, '../../src/parts/parts.module.css'), 'utf8');
        expect(css).not.toMatch(/#[\da-f]{3,8}|rgba?\(|hsla?\(/i);
    });
});

describe('shared page formatters', () => {
    it('formats decimal amounts and integers like the layout helpers', () => {
        expect(amt('1234567.120000009')).toBe('1,234,567.12');
        expect(amt('1234.56789', 3)).toBe('1,234.567');
        expect(amt('')).toBe('–');
        expect(int(1234567)).toBe('1,234,567');
        expect(int('')).toBe('');
        expect(int(null)).toBe('–');
    });

    it('formats relative and absolute Unix timestamps', () => {
        const now = 1_704_067_200;

        expect(ago(now - 30, now)).toBe('just now');
        expect(ago(now - 75, now)).toBe('75s ago');
        expect(ago(now - 3_600, now)).toBe('60 min ago');
        expect(ago(now - 86_400, now)).toBe('24 h ago');
        expect(ago(now - 172_800, now)).toBe('2 days ago');
        expect(ago(null, now)).toBe('–');
        expect(date(now)).toBe('2024-01-01 00:00 UTC');
        expect(date(null)).toBe('–');
    });

    it('shortens long identifiers while preserving short and missing values', () => {
        expect(short('abcdefghijkl')).toBe('abcdef…ijkl');
        expect(short('abcdefghij')).toBe('abcdefghij');
        expect(short(null)).toBe('');
        expect(short('abcdefghijkl', 3, 2)).toBe('abc…kl');
    });
});
