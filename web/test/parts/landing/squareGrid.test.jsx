// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    SquareGrid,
    squareGridLayout,
} from '../../../src/parts/landing/SquareGrid.jsx';

afterEach(cleanup);

describe('squareGridLayout', () => {
    it('uses one square per unit when the total is under the cap', () => {
        expect(squareGridLayout(97, [
            { key: 'first', value: 9, color: 'orange' },
            { key: 'second', value: 0, color: 'gold' },
            { key: 'third', value: 12, color: 'blue' },
        ])).toEqual({
            perSquare: 1,
            squares: 97,
            lit: [
                { key: 'first', color: 'orange', count: 9 },
                { key: 'second', color: 'gold', count: 0 },
                { key: 'third', color: 'blue', count: 12 },
            ],
        });
    });

    it('caps a large total at the maximum square count', () => {
        expect(squareGridLayout(5000, [], 200)).toEqual({
            perSquare: 25,
            squares: 200,
            lit: [],
        });
    });

    it('rounds a positive segment up to one square', () => {
        expect(squareGridLayout(5000, [
            { key: 'small', value: 1, color: 'orange' },
        ]).lit[0].count).toBe(1);
    });

    it('trims the last nonzero segment when rounding overshoots', () => {
        expect(squareGridLayout(3, [
            { key: 'first', value: 2, color: 'orange' },
            { key: 'second', value: 2, color: 'blue' },
        ]).lit).toEqual([
            { key: 'first', color: 'orange', count: 2 },
            { key: 'second', color: 'blue', count: 1 },
        ]);
    });

    it('returns no squares or lit segments for a zero total', () => {
        expect(squareGridLayout(0, [
            { key: 'active', value: 4, color: 'orange' },
        ])).toEqual({
            perSquare: 1,
            squares: 0,
            lit: [{ key: 'active', color: 'orange', count: 0 }],
        });
    });
});

describe('SquareGrid', () => {
    it('renders lit colors in segment order followed by unlit squares', () => {
        const view = render(
            <SquareGrid
                total={6}
                segments={[
                    { key: 'warm', value: 2, color: 'orange' },
                    { key: 'cool', value: 1, color: 'blue' },
                ]}
                label="3 of 6 addresses active"
            />,
        );
        const grid = view.getByRole('img', { name: '3 of 6 addresses active' });
        const squares = [...grid.querySelectorAll('span')];

        expect(squares).toHaveLength(6);
        expect(squares.map((square) => square.style.background)).toEqual([
            'orange',
            'orange',
            'blue',
            'var(--xc-border)',
            'var(--xc-border)',
            'var(--xc-border)',
        ]);
        expect(squares.filter(
            (square) => square.style.background === 'var(--xc-border)',
        )).toHaveLength(3);
        squares.forEach((square) => expect(square.getAttribute('aria-hidden')).toBe('true'));
    });

    it('renders nothing for a zero total', () => {
        const view = render(
            <SquareGrid total={0} segments={[]} label="No addresses" />,
        );

        expect(view.container.firstChild).toBeNull();
    });
});
