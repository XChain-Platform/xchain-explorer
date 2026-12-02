// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { btcCoin, isCoin, networkOf } from '../ap\x69/networks.js';
import { DATA_MENU } from './dataMenu.js';

export const NAV_ITEMS = Object.freeze([
    Object.freeze({ label: 'Home', path: null }),
    Object.freeze({ label: 'Tokens', path: 'tokens' }),
    Object.freeze({ label: 'Actions', path: 'actions' }),
    Object.freeze({ label: 'Markets', path: 'markets' }),
    Object.freeze({ label: 'Validators', path: 'validators' }),
]);

export function menuCoin({ coin, network, preferredCoin }) {
    if (isCoin(coin)) {
        return coin;
    }

    if (isCoin(preferredCoin) && networkOf(preferredCoin) === network) {
        return preferredCoin;
    }

    return btcCoin(network);
}

function legacyHref(base, coin, path) {
    return `${base}/${coin}/${path}`;
}

export function menuLinks({ legacyBase, coin, network, preferredCoin }) {
    const selectedCoin = menuCoin({ coin, network, preferredCoin });
    if (selectedCoin === null) {
        return null;
    }

    const base = legacyBase.replace(/\/$/, '');
    const homeNetwork = isCoin(coin) ? networkOf(coin) : network;
    const home = `/${homeNetwork}`;
    const nav = Object.freeze(
        NAV_ITEMS.map(({ label, path }) => Object.freeze({
            label,
            href: path === null
                ? home
                : legacyHref(base, selectedCoin, path),
        })),
    );
    const history = Object.freeze({
        label: DATA_MENU.history.label,
        href: legacyHref(base, selectedCoin, DATA_MENU.history.path),
    });
    const groups = Object.freeze(DATA_MENU.groups.map(({ label, items }) => Object.freeze({
        label,
        items: Object.freeze(items.map((item) => Object.freeze({
            label: item.label,
            href: legacyHref(base, selectedCoin, item.path),
        }))),
    })));
    const api = Object.freeze({ label: 'API', href: `${base}/api` });
    const about = Object.freeze({ label: 'About', href: `${base}/about` });

    return Object.freeze({ home, nav, history, groups, api, about });
}
