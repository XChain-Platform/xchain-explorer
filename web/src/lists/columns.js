// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ADDRESS_COLUMNS } from './addressColumns.js'
import { TOKEN_COLUMNS } from './tokenColumns.js'
import { listViewCell } from './cells.jsx'
import { VIEW_LISTS, hasViewColumn } from './viewLists.js'

export { ADDRESS_COLUMNS, TOKEN_COLUMNS, VIEW_LISTS }

const REGISTRIES = {
    token: TOKEN_COLUMNS,
    address: ADDRESS_COLUMNS,
}

const COLUMNS_WITH_VIEW = Object.fromEntries(
    Object.entries(REGISTRIES).map(([subject, registry]) => [
        subject,
        Object.fromEntries(Object.keys(registry)
            .filter((list) => hasViewColumn(subject, list))
            .map((list) => [list, [...registry[list], listViewCell(list)]])),
    ]),
)

export function columnsFor(subject, list) {
    const registry = Object.hasOwn(REGISTRIES, subject) ? REGISTRIES[subject] : null

    if (!registry || !Object.hasOwn(registry, list)) return null
    return COLUMNS_WITH_VIEW[subject][list] ?? registry[list]
}
