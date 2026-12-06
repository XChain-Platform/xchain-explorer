// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { int } from '../../parts/format.js';
import { DATA_MENU } from '../../shell/dataMenu.js';

const MENU_LABELS = new Map([
    DATA_MENU.history,
    ...DATA_MENU.groups.flatMap((group) => group.items),
].map(({ label, path }) => [path, label.toLowerCase()]));

function singular(label) {
    const words = label.split(' ');
    const last = words.at(-1);
    if (last.endsWith('ies')) {
        words[words.length - 1] = `${last.slice(0, -3)}y`;
    } else if (/(?:ches|shes|sses|xes)$/.test(last)) {
        words[words.length - 1] = last.slice(0, -2);
    } else if (last.endsWith('s')) {
        words[words.length - 1] = last.slice(0, -1);
    }
    return words.join(' ');
}

function actionLabel(key, count) {
    const label = MENU_LABELS.get(key) ?? key.replaceAll('_', ' ').toLowerCase();
    return count === 1 ? singular(label) : label;
}

export function blockHoldsPhrase(actions) {
    if (actions === null || typeof actions !== 'object' || Array.isArray(actions)) {
        return 'No XChain actions';
    }
    const prototype = Object.getPrototypeOf(actions);
    if (prototype !== Object.prototype && prototype !== null) return 'No XChain actions';

    const heldActions = Object.entries(actions).flatMap(([key, count]) => {
        let value;
        try {
            value = Number(count);
        } catch {
            return [];
        }
        return Number.isFinite(value) && value > 0 ? [{ key, count: value }] : [];
    });

    if (heldActions.length === 0) return 'No XChain actions';

    heldActions.sort((left, right) => {
        if (left.count !== right.count) return right.count - left.count;
        if (left.key < right.key) return -1;
        if (left.key > right.key) return 1;
        return 0;
    });

    const shown = heldActions.slice(0, 3).map(({ key, count }) => (
        `${int(count)} ${actionLabel(key, count)}`
    ));
    const remaining = heldActions.length - shown.length;
    if (remaining > 0) shown.push(`${remaining} more`);
    return shown.join(' · ');
}
