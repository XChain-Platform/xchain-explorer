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

export { ADDRESS_COLUMNS, TOKEN_COLUMNS }

export function columnsFor(subject, list) {
    const registry = subject === 'token'
        ? TOKEN_COLUMNS
        : subject === 'address'
            ? ADDRESS_COLUMNS
            : null

    return registry && Object.hasOwn(registry, list) ? registry[list] : null
}
