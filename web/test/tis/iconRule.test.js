// Copyright © 2025-2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.


import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import { iconEntry, isIconEntry } from '../../src/tis/iconEntry.js';

const { iconAddresses, isIconEntry: isIconForWorker } = createRequire(import.meta.url)('../../../src/icons/resolver.js');

const types = [undefined, 'icon', 'ICON', 'large', 'Large', 'standard', 'hires', 'image/png'];
const names = [undefined, 'icon', ' Icon 64x64 ', 'ICON-256', 'icon_48px', 'my_icon.png', 'Iconic moment', 'Card'];
const sizes = [undefined, '256x256', '64x64', '48', 512, '1024x1024', 'large', '256x1', '300x240', '1x256', '100 x 80 px', '256x0'];

// Every entry by itself and beside others, so each pair of rules meets.
function lists() {
    const all = types.flatMap((type) => names.flatMap((name) => ['name', 'title', 'role'].map((field) => ({ type, [field]: name }))))
        .map((entry, n) => ({ ...entry, size: sizes[n % sizes.length], data: `https://a.example/${n}.png` }));
    return all.map((entry, n) => [entry, all[(n * 7 + 3) % all.length], all[(n * 31 + 11) % all.length]]);
}

describe('the icon of an info file', () => {
    it('is a picture whose name says icon when nothing better is named', () => {
        const duck = { type: 'image/png', name: 'duck.png', data: 'https://a.example/duck.png' };
        const small = { type: 'image/jpeg', name: 'duck_icon.jpg', data: 'https://a.example/duck_icon.jpg' };
        const iconic = { type: 'image/png', name: 'Iconic moment', data: 'https://a.example/iconic.png' };
        const both = (images) => [iconEntry(images).data, iconAddresses({ images })[0]];
        expect(both([duck, iconic, small])).toEqual([small.data, small.data]);
        expect(both([duck, iconic])).toEqual([duck.data, duck.data]);
        expect(isIconEntry(small)).toBe(false);
        expect(both([small, { name: 'icon', data: 'https://a.example/icon.png' }])[0]).toBe('https://a.example/icon.png');
    });

    it('is the same for the token page and the icon worker', () => {
        let icons = 0;
        for (const images of lists()) {
            const page = iconEntry(images);
            icons += Number(isIconEntry(page));
            for (const image of images) expect(isIconForWorker(image), JSON.stringify(image)).toBe(isIconEntry(image));
            expect(iconAddresses({ images })[0], JSON.stringify(images)).toBe(page.data);
        }
        expect(icons).toBeGreaterThan(50);
        expect(icons).toBeLessThan(lists().length);
    });

    it('is the one the first tokens with an icon name', () => {
        const raw = (name) => ({ data: `https://a.example/${name}` });
        const alphamoto = [{ type: 'large', name: 'ALPHAMOTO', ...raw('large.jpg') }, { type: 'icon', size: '256x256', name: 'icon', ...raw('icon.png') }];
        const withoutSize = [{ type: 'large', name: 'XCHAINISHERE', ...raw('large.gif') }, { type: 'icon', name: 'icon', ...raw('icon.jpg') }];
        const onlyLarge = [{ type: 'large', name: 'ARVIK.webp', ...raw('card.webp') }];
        expect([alphamoto, withoutSize, onlyLarge].map((images) => iconEntry(images).data)).toEqual([raw('icon.png').data, raw('icon.jpg').data, raw('card.webp').data]);
        expect([alphamoto, withoutSize, onlyLarge].map((images) => iconAddresses({ images })[0])).toEqual([raw('icon.png').data, raw('icon.jpg').data, raw('card.webp').data]);
    });
});
