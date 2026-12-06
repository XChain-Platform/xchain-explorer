// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ChainSplit } from '../../../src/parts/landing/ChainSplit.jsx';
import styles from '../../../src/parts/landing/chainSplit.module.css';
import ChainSplitDemo from '../../../src/style-guide/sections/landing/ChainSplitDemo.jsx';

afterEach(cleanup);

const items = [
    { coin: 'TBTC', value: 4200 },
    { coin: 'TLTC', value: 'unavailable' },
    { coin: 'TDOGE', value: 7 },
];

const completeHeader = readFileSync('web/src/shell/Router.jsx', 'utf8')
    .split('\n').slice(0, 9).join('\n');

describe('ChainSplit', () => {
    it('has a focused style-guide demo with representative data', () => {
        const source = readFileSync(
            'web/src/style-guide/sections/landing/ChainSplitDemo.jsx',
            'utf8',
        );
        const demo = ChainSplitDemo();
        const split = demo.props.children;

        expect(source.startsWith(`${completeHeader}\n\n`)).toBe(true);
        expect(split.type).toBe(ChainSplit);
        expect(split.props.names).toBe(true);
        expect(split.props.label).toBe('Markets by chain');
        expect(split.props.items).toEqual(items);
    });

    it('keeps item order, formats numbers, and exposes item and row labels', () => {
        const view = render(<ChainSplit items={items} names label="Markets by chain" />);
        const row = view.container.firstElementChild;

        expect(row.getAttribute('aria-label')).toBe('Markets by chain');
        expect([...row.children].map(item => item.textContent)).toEqual([
            'Bitcoin4,200',
            'Litecoinunavailable',
            'Dogecoin7',
        ]);
        expect([...row.children].map(item => item.getAttribute('aria-label'))).toEqual([
            'Bitcoin 4,200',
            'Litecoin unavailable',
            'Dogecoin 7',
        ]);
        expect([...row.querySelectorAll('[role="img"]')].map(badge => badge.ariaLabel)).toEqual([
            'TBTC',
            'TLTC',
            'TDOGE',
        ]);
    });

    it('omits chain names while retaining badges, values, and accessible labels', () => {
        const view = render(<ChainSplit items={items.slice(0, 2)} />);
        const row = view.container.firstElementChild;

        expect(row.getAttribute('aria-label')).toBeNull();
        expect([...row.children].map(item => item.textContent)).toEqual(['4,200', 'unavailable']);
        expect([...row.children].map(item => item.getAttribute('aria-label'))).toEqual([
            'Bitcoin 4,200',
            'Litecoin unavailable',
        ]);
        expect(row.querySelectorAll('[role="img"]')).toHaveLength(2);
    });

    it('adds pill frames only when requested', () => {
        const pills = render(<ChainSplit items={items} pill />);

        expect([...pills.container.firstElementChild.children].every((item) => (
            item.classList.contains(styles.pill)
        ))).toBe(true);
        pills.unmount();

        const plain = render(<ChainSplit items={items} />);
        expect([...plain.container.firstElementChild.children].every((item) => (
            !item.classList.contains(styles.pill)
        ))).toBe(true);
    });

    it('uses an item href for a link and leaves other items unlinked', () => {
        const linkedItems = [
            { ...items[0], href: '/bitcoin-polls' },
            items[1],
        ];
        const view = render(<ChainSplit items={linkedItems} />);
        const renderedItems = [...view.container.firstElementChild.children];
        const link = view.getByRole('link', { name: 'Bitcoin 4,200' });

        expect(renderedItems[0]).toBe(link);
        expect(link.getAttribute('href')).toBe('/bitcoin-polls');
        expect(link.getAttribute('aria-label')).toBe('Bitcoin 4,200');
        expect(renderedItems[1].tagName).toBe('SPAN');
        expect(renderedItems[1].hasAttribute('href')).toBe(false);
    });

    it.each([
        ['missing', undefined],
        ['empty', []],
    ])('renders nothing for %s items', (_case, emptyItems) => {
        const view = render(<ChainSplit items={emptyItems} />);

        expect(view.container.firstChild).toBeNull();
    });
});
