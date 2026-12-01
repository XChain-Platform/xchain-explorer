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
 **********************************************************************/

import { describe, expect, it } from 'vitest';

import { confirmations, primaryAction } from '../../src/pages/tx/summary.js';

describe('primaryAction', () => {
    it('prefers EXECUTE over an earlier SEND', () => {
        const send = { action: 'SEND', action_index: 0 };
        const execute = { action: 'EXECUTE', action_index: 3 };

        expect(primaryAction([send, execute])).toBe(execute);
    });

    it('picks the lowest-index EXECUTE regardless of input order', () => {
        const lower = { action: 'EXECUTE', action_index: 2 };
        const higher = { action: 'EXECUTE', action_index: 7 };

        expect(primaryAction([higher, lower])).toBe(lower);
        expect(primaryAction([lower, higher])).toBe(lower);
    });

    it('picks the lowest index when there is no EXECUTE', () => {
        const lower = { action: 'SEND', action_index: 1 };
        const higher = { action: 'ISSUANCE', action_index: 4 };

        expect(primaryAction([higher, lower])).toBe(lower);
    });

    it('returns null for empty or missing actions', () => {
        expect(primaryAction([])).toBeNull();
        expect(primaryAction()).toBeNull();
    });
});

describe('confirmations', () => {
    it('counts the containing block as the first confirmation', () => {
        expect(confirmations(100, 100)).toBe(1);
    });

    it('does not return a negative count above the tip', () => {
        expect(confirmations(100, 101)).toBe(0);
    });

    it.each([null, '', 'abc'])('returns zero for invalid block index %j', (blockIndex) => {
        expect(confirmations(100, blockIndex)).toBe(0);
    });
});
