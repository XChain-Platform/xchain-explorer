// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ActionDetails } from '../../src/actions/ActionDetails.jsx';

const HASH = '988a16dfdd6be0fa4ab2d3d186df8aba0ff6d7900ceff58e311e11de3cb099a9';
const CASES = [
    [{ action_index: '559' }, 'action/559'], [{ tx: HASH }, `tx/${HASH}`], [{ contract: '61' }, 'contract/61'],
    [{ block: '169625' }, 'block/169625'], [{ amount: '5', tick: 'BEER' }, 'token/BEER'],
    [{ address: 'mpSv5juvz6qzPeW9Ezp112VEcVzjt3JWPP' }, 'address/mpSv5juvz6qzPeW9Ezp112VEcVzjt3JWPP'],
];
const hrefs = (segment) => [...render(<ActionDetails coin="TDOGE" segments={[segment]} />)
    .container.querySelectorAll('a')].map((link) => link.getAttribute('href'));

afterEach(cleanup);

describe('links in the sentence of an action', () => {
    it.each(CASES)('leads %o to the chain of the page, or to the chain it names', (segment, page) => {
        expect(hrefs(segment)).toEqual([`/TDOGE/${page}`]);
        cleanup();
        expect(hrefs({ ...segment, coin: 'TBTC' })).toEqual([`/TBTC/${page}`]);
        cleanup();
        expect(hrefs({ ...segment, coin: null })).toEqual([]);
    });
});
