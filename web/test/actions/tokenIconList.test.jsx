// Copyright © 2025–2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenIcon, TokenPicture } from '../../src/actions/TokenIcon.jsx';
import { startTokenIcons, tokenIconUrl, useTokenIcon } from '../../src/actions/tokenIcons.js';
import { iconEntry } from '../../src/tis/iconEntry.js';

const MARK = '0123456789ab';
const DEFAULT = '/icon/default.png';
const settle = () => act(async () => { await new Promise((resolve) => { setTimeout(resolve); }); });
const serving = (icons) => ({ read: vi.fn(async () => ({ v: 1, icons })) });
const sources = (view) => [...view.container.querySelectorAll('img')].map((image) => image.getAttribute('src'));

beforeEach(() => startTokenIcons(null));
afterEach(() => { cleanup(); startTokenIcons(null); });

describe('token icons from the icon list', () => {
    it('shows 100 tokens with one request for the list and one default picture', async () => {
        const client = serving([['T5', MARK]]);
        startTokenIcons(client);
        const view = render(<>{Array.from({ length: 100 }, (_, n) => <TokenIcon key={n} coin="BTC" tick={`T${n}`} />)}</>);
        await settle();
        expect(client.read.mock.calls).toEqual([['iconIndex', { BASE: 'BTC', network: 'mainnet' }]]);
        const seen = sources(view);
        expect(seen).toHaveLength(100);
        expect(seen[5]).toBe(`/icon/BTC/mainnet/T5.png?s=64&v=${MARK}`);
        expect(new Set(seen)).toEqual(new Set([DEFAULT, seen[5]]));
    });

    it('asks for the large picture where the place is larger than 32 pixels', async () => {
        startTokenIcons(serving([['GOLD', MARK]]));
        const view = render(<><TokenPicture coin="BTC" tick="GOLD" side={32} /><TokenPicture coin="BTC" tick="GOLD" side={48} /></>);
        await settle();
        expect(sources(view)).toEqual([`/icon/BTC/mainnet/GOLD.png?s=64&v=${MARK}`, `/icon/BTC/mainnet/GOLD.png?v=${MARK}`]);
    });

    it('uses the plain address when the server has no list', async () => {
        startTokenIcons({ read: async () => { throw new Error('404'); } });
        const view = render(<TokenIcon coin="TBTC" tick="GOLD" />);
        await settle();
        expect(sources(view)).toEqual(['/icon/BTC/testnet/GOLD.png']);
    });

    it('uses the plain address when the answer is no list', async () => {
        startTokenIcons({ read: async () => ({ icons: 'no' }) });
        const view = render(<TokenIcon coin="BTC" tick="GOLD" />);
        await settle();
        expect(sources(view)).toEqual(['/icon/BTC/mainnet/GOLD.png']);
    });

    it('keeps apart names that differ in capital letters or look like parts of an object', async () => {
        startTokenIcons(serving([['gold', MARK], ['__proto__', MARK]]));
        const view = render(<>{['GOLD', 'gold', '__proto__', 'constructor'].map((tick) => <TokenIcon key={tick} coin="BTC" tick={tick} />)}</>);
        await settle();
        expect(sources(view)).toEqual([DEFAULT, `/icon/BTC/mainnet/gold.png?s=64&v=${MARK}`, `/icon/BTC/mainnet/__proto__.png?s=64&v=${MARK}`, DEFAULT]);
    });

    it('reads one list for each blockchain and network', async () => {
        const client = serving([]);
        startTokenIcons(client);
        render(<><TokenIcon coin="BTC" tick="A" /><TokenIcon coin="TDOGE" tick="A" /><TokenIcon coin="BTC" tick="B" /></>);
        await settle();
        expect(client.read.mock.calls.map(([, place]) => place)).toEqual([{ BASE: 'BTC', network: 'mainnet' }, { BASE: 'DOGE', network: 'testnet' }]);
    });

    it('tells a token that keeps the default logo from one without an icon', async () => {
        startTokenIcons(serving([['LISTED', '']]));
        const known = {};
        function Probe({ tick }) { known[tick] = useTokenIcon('BTC', tick); return null; }
        render(<><Probe tick="LISTED" /><Probe tick="OTHER" /></>);
        await settle();
        expect(known).toEqual({ LISTED: { url: DEFAULT, known: 'default' }, OTHER: { url: DEFAULT, known: 'none' } });
    });

    it('puts a name with a slash behind the question mark and packs every other sign', () => {
        expect(tokenIconUrl('BTC', 'A/B')).toBe('/icon/BTC/mainnet/_.png?t=A%2FB');
        expect(tokenIconUrl('BTC', '100%#?.')).toBe('/icon/BTC/mainnet/100%25%23%3F..png');
    });
});

describe('the picture an info file names for its icon', () => {
    const icon = (size, data) => ({ type: 'icon', size, data });

    it('takes 256 pixels, else the next larger one, else the largest below', () => {
        const all = [icon('48x48', 'a'), icon('512x512', 'b'), icon('256x256', 'c'), icon('1024x1024', 'd'), icon(undefined, 'e'), { type: 'large', data: 'f' }];
        const best = (...names) => iconEntry(all.filter(({ data }) => names.includes(data))).data;
        expect(best('a', 'b', 'c', 'd', 'e', 'f')).toBe('c');
        expect(best('a', 'b', 'd', 'e', 'f')).toBe('b');
        expect(best('a', 'e', 'f')).toBe('a');
        expect(best('e', 'f')).toBe('e');
        expect(best('f')).toBe('f');
        expect(iconEntry([])).toBeUndefined();
        const art = { type: 'image/png', name: 'art.png', data: 'g' };
        const named = { type: 'image/png', name: 'icon', data: 'h' };
        expect(iconEntry([art, named]).data).toBe('h');
        expect(iconEntry([named, icon('48x48', 'a')]).data).toBe('a');
        expect(iconEntry([art]).data).toBe('g');
        expect(iconEntry([art, { ...named, name: 'Iconic moment' }]).data).toBe('g');
        const trap = { toString: 1, valueOf: 1 };
        expect(iconEntry([{ type: trap, name: trap, role: trap, size: trap }, { type: 'icon', size: trap, data: 'i' }]).data).toBe('i');
    });
});
