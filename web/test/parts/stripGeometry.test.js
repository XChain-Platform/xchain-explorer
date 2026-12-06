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

import { readStripGeometry } from '../../src/parts/stripGeometry.js';
import { hiddenTabIds } from '../../src/parts/tabOverflow.js';

function defineGeometry(element, geometry) {
    for (const [property, value] of Object.entries(geometry)) {
        Object.defineProperty(element, property, {
            configurable: true,
            value: property === 'getBoundingClientRect' ? () => value : value,
        });
    }
}

describe('readStripGeometry', () => {
    it('reads tab positions in the scrolling container content', () => {
        const container = document.createElement('div');
        const contentLefts = [0, 440, 880, 1320, 1760, 2200];
        const widths = [440, 440, 440, 440, 440, 444];
        const ids = ['one', 'two', 'three', 'four', 'five', 'six'];
        const tabs = contentLefts.map((contentLeft, index) => {
            const tab = document.createElement('button');
            defineGeometry(tab, {
                getBoundingClientRect: {
                    left: 100 + contentLeft - 1452,
                    width: widths[index],
                },
            });
            return tab;
        });
        defineGeometry(container, {
            scrollLeft: 1452,
            clientWidth: 1192,
            getBoundingClientRect: { left: 100 },
        });

        const geometry = readStripGeometry(container, tabs, ids);

        expect(geometry).toEqual({
            scrollLeft: 1452,
            width: 1192,
            tabs: ids.map((id, index) => ({
                id,
                left: contentLefts[index],
                width: widths[index],
            })),
        });
        expect(hiddenTabIds(geometry)).toEqual(['one', 'two', 'three', 'four']);
    });

    it('falls back to offsets when a tab has no layout width', () => {
        const container = document.createElement('div');
        const tab = document.createElement('button');
        defineGeometry(container, {
            scrollLeft: 0,
            clientWidth: 200,
            getBoundingClientRect: { left: 100 },
        });
        defineGeometry(tab, {
            offsetLeft: 80,
            offsetWidth: 70,
            getBoundingClientRect: { left: 0, width: 0 },
        });

        expect(readStripGeometry(container, [tab], ['fallback']).tabs).toEqual([
            { id: 'fallback', left: 80, width: 70 },
        ]);
    });

    it('uses indexes when ids are not supplied', () => {
        const container = document.createElement('div');
        const tabs = [document.createElement('button'), document.createElement('button')];
        defineGeometry(container, {
            scrollLeft: 0,
            clientWidth: 200,
            getBoundingClientRect: { left: 0 },
        });
        tabs.forEach((tab, index) => {
            defineGeometry(tab, {
                getBoundingClientRect: { left: index * 50, width: 50 },
            });
        });

        expect(readStripGeometry(container, tabs).tabs.map(({ id }) => id)).toEqual([0, 1]);
    });

    it('returns no tabs for an empty or absent element list', () => {
        const container = document.createElement('div');
        defineGeometry(container, {
            scrollLeft: 12,
            clientWidth: 200,
            getBoundingClientRect: { left: 0 },
        });

        expect(readStripGeometry(container, []).tabs).toEqual([]);
        expect(readStripGeometry(container).tabs).toEqual([]);
    });
});
