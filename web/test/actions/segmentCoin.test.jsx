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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../src/actions/ActionDetails.jsx';

beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
        configurable: true,
        get: () => 1000,
    });
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
        configurable: true,
        get: () => 100,
    });
});

afterEach(() => {
    cleanup();
    delete HTMLElement.prototype.clientWidth;
    delete HTMLElement.prototype.scrollWidth;
});

describe('address segment coins', () => {
    it('uses a segment coin when present and otherwise uses the line coin', () => {
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[
                    { address: 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4', coin: 'TDOGE' },
                    { text: ' to ' },
                    { address: 'tb1qdest0000000000000000000000000000000000' },
                ]}
            />,
        );

        expect(view.getByRole('link', { name: 'nYE1cteYw35ztiQqRAHY9TcXMgH75116d4' }).getAttribute('href'))
            .toBe('/TDOGE/address/nYE1cteYw35ztiQqRAHY9TcXMgH75116d4');
        expect(view.getByRole('link', { name: 'tb1qdest0000000000000000000000000000000000' }).getAttribute('href'))
            .toBe('/TBTC/address/tb1qdest0000000000000000000000000000000000');
        expect(view.container.firstElementChild.getAttribute('title'))
            .toBe('nYE1cteYw35ztiQqRAHY9TcXMgH75116d4 to tb1qdest0000000000000000000000000000000000');
    });
});
