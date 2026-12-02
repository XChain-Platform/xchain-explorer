// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function readStripGeometry(container, tabElements, ids = []) {
    const scrollLeft = container.scrollLeft;
    const containerRect = container.getBoundingClientRect();
    const elements = Array.from(tabElements ?? []);

    return {
        scrollLeft,
        width: container.clientWidth,
        tabs: elements.map((tab, index) => {
            const tabRect = tab.getBoundingClientRect();

            return {
                id: ids[index] ?? index,
                left: tabRect.width === 0
                    ? tab.offsetLeft
                    : tabRect.left - containerRect.left + scrollLeft,
                width: tabRect.width === 0 ? tab.offsetWidth : tabRect.width,
            };
        }),
    };
}
