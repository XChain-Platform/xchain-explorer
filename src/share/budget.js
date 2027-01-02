/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *
 **********************************************************************
 *
 * XChain Explorer - the database reads one preview card may cost
 *
 ********************************************************************/

'use strict';

const MAX_READS = 4;
const MAX_PICTURE_BYTES = 5 * 1024 * 1024;

class CardBudget {
    constructor(reads = MAX_READS){
        this.readsLeft = reads;
    }

    // True when so many reads are still allowed, and then they are spent.
    spend(reads){
        if(this.readsLeft < reads) return false;
        this.readsLeft -= reads;
        return true;
    }
}

module.exports = { CardBudget, MAX_READS, MAX_PICTURE_BYTES };
