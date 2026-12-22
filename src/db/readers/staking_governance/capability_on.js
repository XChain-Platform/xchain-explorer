/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - the one test for a validator capability being on
 *
 * Shared by the hub status fold and the staking summary, so a key cannot read
 * active on one card and unqualified on the other.
 *
 ********************************************************************/

'use strict';

// Report a capability row as on only when it is qualified, self-tested and enabled.
function capabilityOn(row){
    return Boolean(row) && Number(row.qualified) === 1 &&
        Number(row.self_test_ok) === 1 && Number(row.enabled) === 1;
}

module.exports = { capabilityOn };
