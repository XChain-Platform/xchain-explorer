/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

import { describe, expect, it } from 'vitest';
import { actionListPath } from '../../src/actions/actionListPath.js';

describe('actionListPath', () => {
    it.each([
        ['SEND', 'sends'],
        ['ORDER_CANCEL', 'order_cancels'],
        ['DISPENSER_EXPIRE', 'dispenser_expires'],
        ['EXECUTE', 'executions'],
        ['DEPLOY', 'contracts'],
        ['SWEEP', 'sweeps'],
        ['XBRIDGE', null],
        ['XPOLICY', null],
    ])('maps %s to %s', (action, expected) => {
        expect(actionListPath(action)).toBe(expected);
    });
});
