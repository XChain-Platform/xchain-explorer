// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TokenIcon, tokenIconUrl } from '../../src/actions/TokenIcon.jsx';

afterEach(cleanup);

describe('TokenIcon', () => {
    it('builds icon URLs only for known coins and non-empty ticks', () => {
        expect(tokenIconUrl('TBTC', 'DOGE.BRIDGEQA'))
            .toBe('/icon/BTC/testnet/DOGE.BRIDGEQA.png');
        expect(tokenIconUrl('TBTC', '')).toBeNull();
        expect(tokenIconUrl('NOPE', 'XCHAIN')).toBeNull();
    });

    it('renders the token icon image attributes', () => {
        const view = render(<TokenIcon coin="TBTC" tick="XCHAIN" />);
        const images = view.container.querySelectorAll('img');

        expect(images).toHaveLength(1);
        expect(images[0].getAttribute('src')).toBe('/icon/BTC/testnet/XCHAIN.png');
        expect(images[0].getAttribute('alt')).toBe('');
        expect(images[0].getAttribute('width')).toBe('16');
        expect(images[0].getAttribute('height')).toBe('16');
        expect(images[0].getAttribute('loading')).toBe('lazy');
        expect(images[0].getAttribute('decoding')).toBe('async');
    });

    it('renders no image for an empty tick', () => {
        const view = render(<TokenIcon coin="TBTC" tick="" />);

        expect(view.container.querySelector('img')).toBeNull();
    });

    it('defines the token icon dimensions and shape', () => {
        const css = readFileSync(
            'web/src/actions/actionDetails.module.css',
            'utf8',
        );
        const rule = css.match(/\.tokenIcon\s*\{([^}]*)\}/)?.[1];

        expect(rule).toMatch(/width:\s*1em/);
        expect(rule).toMatch(/height:\s*1em/);
        expect(rule).toMatch(/border-radius:\s*50%/);
    });
});
