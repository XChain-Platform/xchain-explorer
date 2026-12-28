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

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Amount } from '../../src/money/Amount.jsx';
import { multiplyDecimals } from '../../src/money/decimal.js';
import { fiat } from '../../src/money/fiat.js';

const coin = { price: { usd: '59933.00' } };

afterEach(cleanup);

describe('fiat', () => {
    it('formats zero with two decimal places', () => {
        expect(fiat('0', coin.price.usd)).toBe('$0.00');
    });

    it('uses two significant digits below one cent', () => {
        expect(fiat('0.00000001', coin.price.usd)).toBe('$0.00060');
    });

    it('groups dollar values', () => {
        expect(fiat('1', coin.price.usd)).toBe('$59,933.00');
    });

    it.each([undefined, null, '', 'abc', Infinity])('returns no text for unusable price %s', (price) => {
        expect(fiat('1', price)).toBe('');
    });

    it.each([undefined, null, ''])('returns no text for missing amount %s', (amount) => {
        expect(fiat(amount, coin.price.usd)).toBe('');
    });
});

describe('multiplyDecimals', () => {
    it('multiplies decimal strings without floating point conversion', () => {
        expect(multiplyDecimals('2', '0.5')).toBe('1');
    });

    it('counts a value that is not a plain decimal string as zero', () => {
        expect(multiplyDecimals('1e3', '12.5')).toBe('0');
    });

    it('keeps the product sign and trims a bare fractional point', () => {
        expect(multiplyDecimals('-2.500', '4.0')).toBe('-10');
    });

    it('keeps a 30-digit supply product exact', () => {
        expect(multiplyDecimals('123456789012345678901234567890', '0.12345678'))
            .toBe('15241577640603577764060357776.3907942');
    });
});

describe('Amount', () => {
    it('renders the coin amount, unit, and muted dollar text', () => {
        const view = render(<Amount amount="1" unit="TBTC" coin={coin} />);
        const dollarText = view.getByText('$59,933.00');

        expect(view.getByText('1 TBTC')).toBeTruthy();
        expect(dollarText.className).toBe('xe-fiat');
        expect(dollarText.style.color).toBe('var(--xc-text-muted)');
        expect(dollarText.style.fontSize).toBe('0.92em');
        expect(dollarText.style.fontWeight).toBe('500');
        expect(dollarText.style.marginLeft).toBe('8px');
    });

    it('reads a holding under one cent as under one cent', () => {
        const view = render(<Amount amount="0.00000001" unit="TBTC" coin={coin} />);

        expect(view.getByText('<$0.01')).toBeTruthy();
    });

    it('omits dollar text when the coin has no price', () => {
        const view = render(<Amount amount="1" unit="TBTC" coin={{}} />);

        expect(view.getByText('1 TBTC')).toBeTruthy();
        expect(view.queryByText(/^\$/)).toBeNull();
    });
});
