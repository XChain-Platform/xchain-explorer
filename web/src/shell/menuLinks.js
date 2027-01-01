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
import { listConfig } from '../templates/listRegistry.js';
import { DATA_MENU } from './dataMenu.js';
import { TASK_MENUS } from './taskMenus.js';

const PHONE_NAV_ITEMS = Object.freeze([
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

function localHref(coin, path, allChains = false) {
    if (allChains && path === 'mempool') return `/${networkOf(coin)}/mempool`;
    if (listConfig(path)?.multiChain === true) {
        return `/${networkOf(coin)}/${path}`;
    }
    return `/${coin}/${path}`;
}

function freezeItem(item, coin, allChains) {
    return Object.freeze({
        label: item.label,
        href: localHref(coin, item.path, allChains),
    });
}

function taskMenus({ coin, history, groups, api, allChains }) {
    const groupByLabel = new Map(groups.map((group) => [group.label, group]));
    const sourceGroupByLabel = new Map(DATA_MENU.groups.map((group) => [group.label, group]));

    function resolveGroup(label) {
        if (label === history.label) {
            return Object.freeze({ label, single: true, items: Object.freeze([history]) });
        }
        if (label === api.label) {
            return Object.freeze({ label, single: true, items: Object.freeze([api]) });
        }
        return groupByLabel.get(label);
    }

    function resolveFeatured(featured) {
        if (featured.group === api.label) {
            return Object.freeze({ ...api, note: featured.note });
        }
        const sourceGroup = sourceGroupByLabel.get(featured.group);
        const sourceItem = sourceGroup.items.find(({ label }) => label === featured.item);
        return Object.freeze({
            label: featured.label ?? sourceItem.label,
            href: localHref(coin, sourceItem.path, allChains),
            note: featured.note,
        });
    }

    return Object.freeze(TASK_MENUS.map((menu) => Object.freeze({
        key: menu.key,
        label: menu.label,
        featured: Object.freeze(menu.featured.map(resolveFeatured)),
        columns: Object.freeze(menu.columns.map((column) => Object.freeze(
            column.map(resolveGroup),
        ))),
    })));
}

export function menuLinks({ coin, network, preferredCoin }) {
    const selectedCoin = menuCoin({ coin, network, preferredCoin });
    if (selectedCoin === null) {
        return null;
    }

    const allChains = !isCoin(coin);
    const homeNetwork = isCoin(coin) ? networkOf(coin) : network;
    const home = `/${homeNetwork}`;
    const phoneNav = Object.freeze(
        PHONE_NAV_ITEMS.map((item) => freezeItem(item, selectedCoin, allChains)),
    );
    const history = freezeItem(DATA_MENU.history, selectedCoin, allChains);
    const groups = Object.freeze(DATA_MENU.groups.map(({ label, items }) => Object.freeze({
        label,
        items: Object.freeze(items.map((item) => freezeItem(item, selectedCoin, allChains))),
    })));
    const api = Object.freeze({ label: 'API', href: '/api' });
    const about = Object.freeze({ label: 'About', href: '/about' });
    const menus = taskMenus({ coin: selectedCoin, history, groups, api, allChains });

    return Object.freeze({
        home,
        nav: Object.freeze([]),
        menus,
        phoneNav,
        history,
        groups,
        api,
        about,
    });
}
