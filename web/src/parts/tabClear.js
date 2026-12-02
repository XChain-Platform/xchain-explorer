// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export const FADE_INSET_PX = 24;

export function isTabClear(strip, tab) {
    if (!strip || !tab) {
        return false;
    }

    const stripRect = strip.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    const startInset = strip.getAttribute('data-overflow-start') === 'true'
        ? FADE_INSET_PX
        : 0;
    const endInset = strip.getAttribute('data-overflow-end') === 'true'
        ? FADE_INSET_PX
        : 0;

    return tabRect.left >= stripRect.left + startInset
        && tabRect.right <= stripRect.right - endInset;
}

export function tabKeyTarget(key, index, count) {
    if (count < 1) {
        return null;
    }

    if (key === 'ArrowRight' || key === 'ArrowDown') {
        return (index + 1) % count;
    }
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
        return (index - 1 + count) % count;
    }
    if (key === 'Home') {
        return 0;
    }
    if (key === 'End') {
        return count - 1;
    }
    return null;
}
