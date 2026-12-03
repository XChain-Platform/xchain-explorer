// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import { stripEdges } from '../../src/parts/stripEdges.js';
import { readStripGeometry } from '../../src/parts/stripGeometry.js';

function defineGeometry(element, geometry) {
    for (const [property, value] of Object.entries(geometry)) {
        Object.defineProperty(element, property, {
            configurable: true,
            value: property === 'getBoundingClientRect' ? () => value : value,
        });
    }
}

const tabs = [0, 100, 200].map((left) => ({ left, width: 100 }));

describe('stripEdges', () => {
    it('returns no edges when all tabs fit the strip', () => {
        expect(stripEdges({ width: 300, tabs })).toEqual({ start: false, end: false });
    });

    it.each([
        [0, { start: false, end: true }],
        [75, { start: true, end: true }],
        [150, { start: true, end: false }],
    ])('finds the cut-off edges at scroll position %i', (scrollLeft, expected) => {
        expect(stripEdges({ scrollLeft, width: 150, tabs })).toEqual(expected);
    });

    it('allows a sub-pixel overhang without showing an edge', () => {
        expect(stripEdges({
            width: 100,
            tabs: [{ left: 0, width: 100.5 }],
        })).toEqual({ start: false, end: false });
    });

    it('returns no edges for invalid geometry', () => {
        expect(stripEdges({ width: 100, tabs: undefined })).toEqual({
            start: false,
            end: false,
        });
        expect(stripEdges({ width: Number.NaN, tabs })).toEqual({
            start: false,
            end: false,
        });
    });

    it('accepts geometry returned by readStripGeometry', () => {
        const container = document.createElement('div');
        const tabElements = [0, 100, 200].map((left) => {
            const tab = document.createElement('button');
            defineGeometry(tab, {
                getBoundingClientRect: { left: 50 + left - 75, width: 100 },
            });
            return tab;
        });
        defineGeometry(container, {
            scrollLeft: 75,
            clientWidth: 150,
            getBoundingClientRect: { left: 50 },
        });

        expect(stripEdges(readStripGeometry(container, tabElements))).toEqual({
            start: true,
            end: true,
        });
    });
});
