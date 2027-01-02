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
 * XChain Explorer - tests that measure memory or time, and coverage counters
 *
 ********************************************************************/

'use strict';

// c8 sets this for the process it counts in. The counters slow every collection and
// keep memory of their own, so a figure for memory or time says nothing there.
const countersOn = Boolean(process.env.NODE_V8_COVERAGE);

/** A test that only measures: skipped while the counters run. */
function itMeasures(title, run){
    if(countersOn) return it.skip(title + ' (skipped: coverage counters distort memory and time)', run);
    return it(title, run);
}

/** A test that also checks behaviour: it always runs, and leaves its figure out while the counters run. */
function itAlsoMeasures(title, run){
    return it(countersOn ? title + ' (figure left out: coverage counters distort memory and time)' : title, run);
}

module.exports = { countersOn, itMeasures, itAlsoMeasures };
