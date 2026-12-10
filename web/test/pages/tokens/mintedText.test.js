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

import { mintedText } from '../../../src/pages/tokens/mintedText.js';

describe('mintedText', () => {
    it.each([
        ['832100', '832100', '100% of max'],
        ['832099', '832100', '99% of max'],
        ['1', '3', '33% of max'],
        ['1234', '100000', '1% of max'],
        ['26.5', '100', '26% of max'],
        ['7', '1000', '0.70% of max'],
        ['999', '100000', '0.99% of max'],
        ['1', '10000', '0.01% of max'],
        ['1', '1000000', 'under 0.01% of max'],
        ['0', '1000', '0% of max'],
        ['', '1000', '0% of max'],
    ])('formats supply %s with max %s as %s', (supply, maxSupply, expected) => {
        expect(mintedText(supply, maxSupply)).toBe(expected);
    });

    it.each(['0', '', null])('reports no max for %s', (maxSupply) => {
        expect(mintedText('26', maxSupply)).toBe('No max');
    });
});
