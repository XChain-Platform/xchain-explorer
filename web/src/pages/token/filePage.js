// Copyright © 2025-2027 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { isCoin } from '../../api/networks.js';
import { actionPath } from '../../dispenser/dispenser.js';
import { actionRefTarget } from '../../tis/dataRefs.js';

/** The page of a file on the chain. A file kept anywhere else has none. */
export function filePage(ref, coin) {
    const target = coin ? actionRefTarget(ref, coin) : null;
    return target && isCoin(target.coin) ? `${actionPath(target.coin, target.index)}?tab=file` : undefined;
}
