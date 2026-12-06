// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function stripEdges({ scrollLeft = 0, viewportLeft = scrollLeft, width, tabs }) {
    if (!Array.isArray(tabs) || !Number.isFinite(width)) {
        return { start: false, end: false };
    }

    const viewportRight = viewportLeft + width;

    return {
        start: tabs.some((tab) => tab.left < viewportLeft - 1),
        end: tabs.some((tab) => tab.left + tab.width > viewportRight + 1),
    };
}
