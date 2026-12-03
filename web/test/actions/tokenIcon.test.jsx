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
import { ActionDetails } from '../../src/actions/ActionDetails.jsx';
import { tokenCell } from '../../src/lists/cells.jsx';

afterEach(cleanup);

describe('token icons', () => {
    it('renders an amount, icon, and token name in order inside one link', () => {
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[{ amount: '5', tick: 'DOGE.BRIDGEQA' }]}
            />,
        );
        const link = view.getByRole('link', { name: '5 DOGE.BRIDGEQA' });
        const [amount, icon, tick] = link.childNodes;

        expect(link.textContent).toBe('5 DOGE.BRIDGEQA');
        expect(amount.textContent).toBe('5 ');
        expect(icon.tagName).toBe('IMG');
        expect(icon.getAttribute('src')).toBe('/icon/BTC/testnet/DOGE.BRIDGEQA.png');
        expect(icon.getAttribute('alt')).toBe('');
        expect(tick.textContent).toBe('DOGE.BRIDGEQA');
    });

    it('renders a token cell icon before the token name', () => {
        const cell = tokenCell('Token', 'tick');
        const view = render(cell.render(
            { tick: 'DOGE.BRIDGEQA' },
            0,
            { coin: 'TBTC' },
        ));
        const link = view.getByRole('link', { name: 'DOGE.BRIDGEQA' });
        const [icon, tick] = link.childNodes;

        expect(icon.tagName).toBe('IMG');
        expect(icon.getAttribute('src')).toBe('/icon/BTC/testnet/DOGE.BRIDGEQA.png');
        expect(tick.textContent).toBe('DOGE.BRIDGEQA');
    });

    it('renders no icon for an amount segment without a tick', () => {
        const view = render(
            <ActionDetails coin="TBTC" segments={[{ amount: '5' }]} />,
        );

        expect(view.container.querySelector('img')).toBeNull();
        expect(view.container.textContent).toBe('5');
    });

    it('keeps non-square token art from stretching', () => {
        const css = readFileSync(
            'web/src/actions/actionDetails.module.css',
            'utf8',
        );
        const rule = css.match(/\.tokenIcon\s*\{([^}]*)\}/)?.[1];

        expect(rule).toMatch(/object-fit:\s*contain/);
    });
});
