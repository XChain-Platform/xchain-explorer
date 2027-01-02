// Copyright © 2025-2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// Which token has which icon. The server tells it once for each blockchain, as pairs of
// a token's name and the mark of its picture. With the mark in the address a browser may
// keep a picture for a year, and a new picture has a new address. A token that is not in
// the list shows the default logo without asking the server for it.

import { useEffect, useSyncExternalStore } from 'react';
import { apiClient } from '../api/client.js';
import { baseOf, networkOf } from '../api/networks.js';

const FRESH_MS = 5 * 60 * 1000;
const SMALL = '64';

export const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

const lists = new Map();
const watchers = new Set();
let reader = null;

// Called once when the app starts. Without it, as in a lone component, icons have their plain addresses.
export function startTokenIcons(client) {
    reader = client;
    lists.clear();
}

function keep(place, list) {
    lists.set(place, list);
    for (const tell of watchers) tell();
}

function marksOf(answer) {
    if (!Array.isArray(answer?.icons)) throw new TypeError('not an icon list');
    return new Map(answer.icons);
}

function readList(place, coin) {
    const known = lists.get(place);
    if (!reader || known?.reading || Date.now() - (known?.at ?? -Infinity) < FRESH_MS) return;
    keep(place, { marks: known?.marks ?? null, reading: true, at: 0 });
    Promise.resolve()
        .then(() => reader.read('iconIndex', { BASE: baseOf(coin), network: networkOf(coin) }))
        .then(marksOf)
        .then(
            (marks) => keep(place, { marks, at: Date.now() }),
            () => keep(place, { marks: known?.marks ?? null, failed: true, at: Date.now() }),
        );
}

// Many web servers refuse a slash in a path, even an encoded one, so such a name goes behind the "?".
export function tokenIconUrl(coin, tick, query = {}) {
    const base = baseOf(coin);
    if (tick == null || tick === '' || base === null) return null;
    const slash = String(tick).includes('/');
    return apiClient.url(
        'icon',
        { BASE: base, network: networkOf(coin), tick: slash ? '_' : tick },
        slash ? { ...query, t: tick } : query,
    );
}

function watch(tell) {
    watchers.add(tell);
    return () => watchers.delete(tell);
}

/**
 * The address of a token's icon.
 *
 * @param {boolean} small for a place of 32 pixels or less
 * @returns {{url: string|null, known: 'icon'|'default'|'none'|'loading'|'unknown'}} default: the token
 *          keeps the default logo on purpose; none: no icon was found; unknown: the server has no list
 */
export function useTokenIcon(coin, tick, small = false) {
    const base = baseOf(coin);
    const place = base === null || tick == null || tick === '' ? null : `${base}/${networkOf(coin)}`;
    const list = useSyncExternalStore(watch, () => lists.get(place), () => undefined);
    useEffect(() => {
        if (place !== null) readList(place, coin);
    }, [place, coin, list]);
    if (place === null) return { url: null, known: 'none' };
    if (!reader || (!list?.marks && list?.failed)) return { url: tokenIconUrl(coin, tick), known: 'unknown' };
    if (!list?.marks) return { url: DEFAULT_TOKEN_ICON, known: 'loading' };
    const mark = list.marks.get(String(tick));
    if (!mark) return { url: DEFAULT_TOKEN_ICON, known: mark === '' ? 'default' : 'none' };
    return { url: tokenIconUrl(coin, tick, small ? { s: SMALL, v: mark } : { v: mark }), known: 'icon' };
}
