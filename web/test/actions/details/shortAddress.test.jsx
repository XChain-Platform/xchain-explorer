// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../../src/actions/ActionDetails.jsx';
import { actionDetails } from '../../../src/actions/details/index.js';

const ADDRESS = 'tb1qn0jnafa3uyf8qm3ycxfr2gqv8ud6tgr3ahml8c';

afterEach(cleanup);

describe('ActionDetails short addresses', () => {
    it('fits a SEND address link and retains its full accessible name', () => {
        const segments = actionDetails('SEND', {
            amount: '1275',
            destination: 'recipient-address',
            source: ADDRESS,
            tick: 'TESTTOK',
        }, 'TBTC');
        const view = render(<ActionDetails coin="TBTC" segments={segments} />);
        const link = view.getByRole('link', { name: ADDRESS });

        expect(link.textContent).toBe('tb1qn0…ahml8c');
        expect(link.getAttribute('aria-label')).toBe(ADDRESS);
        expect(link.getAttribute('title')).toBe(ADDRESS);
        expect(link.getAttribute('href')).toBe(`/TBTC/address/${ADDRESS}`);
    });
});
