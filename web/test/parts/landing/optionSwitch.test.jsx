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
import { resolve } from 'node:path';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OptionSwitch } from '../../../src/parts/landing/OptionSwitch.jsx';
import { TOKEN_VALUES } from '../../../src/style-guide/sections/TokensSection.jsx';

const styles = readFileSync(resolve(
    process.cwd(),
    'web/src/parts/landing/optionSwitch.module.css',
), 'utf8');

const options = [
    { value: 'usd', label: 'USD' },
    { value: 'eur', label: 'EUR' },
    { value: 'gbp', label: 'GBP' },
];

function renderSwitch(props = {}) {
    return render(
        <OptionSwitch
            label="Fiat currency"
            options={options}
            value="eur"
            onChange={() => {}}
            {...props}
        />,
    );
}

afterEach(cleanup);

describe('OptionSwitch', () => {
    it('uses only tokens catalogued by the Explorer style guide', () => {
        const cataloguedTokens = new Set(TOKEN_VALUES.map((token) => token.name));
        const usedTokens = [...new Set(styles.match(/--xc-[a-z0-9-]+/gu))];

        expect(usedTokens.every((token) => cataloguedTokens.has(token))).toBe(true);
    });

    it('renders radio options in order with the chosen option checked and tabbable', () => {
        const view = renderSwitch();
        const group = view.getByRole('radiogroup', { name: 'Fiat currency' });
        const radios = view.getAllByRole('radio');

        expect(group).toBeTruthy();
        expect(radios.map((radio) => radio.textContent)).toEqual(['USD', 'EUR', 'GBP']);
        expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual([
            'false',
            'true',
            'false',
        ]);
        expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1]);
    });

    it('reports a changed option on click without reporting the chosen option', () => {
        const onChange = vi.fn();
        const view = renderSwitch({ onChange });
        const eur = view.getByRole('radio', { name: 'EUR' });
        const gbp = view.getByRole('radio', { name: 'GBP' });

        fireEvent.click(gbp);
        expect(gbp.getAttribute('aria-checked')).toBe('false');
        expect(eur.getAttribute('aria-checked')).toBe('true');

        fireEvent.click(eur);

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith('gbp');
    });

    it('moves focus and reports changes for left and right arrow keys', () => {
        const onChange = vi.fn();
        const view = renderSwitch({ onChange });
        const eur = view.getByRole('radio', { name: 'EUR' });
        const gbp = view.getByRole('radio', { name: 'GBP' });
        const usd = view.getByRole('radio', { name: 'USD' });

        eur.focus();
        fireEvent.keyDown(eur, { key: 'ArrowRight' });
        expect(onChange).toHaveBeenLastCalledWith('gbp');
        expect(document.activeElement).toBe(gbp);

        fireEvent.keyDown(eur, { key: 'ArrowLeft' });
        expect(onChange).toHaveBeenLastCalledWith('usd');
        expect(document.activeElement).toBe(usd);
    });

    it('wraps arrow navigation at both ends', () => {
        const onChange = vi.fn();
        const view = renderSwitch({ onChange });
        const usd = view.getByRole('radio', { name: 'USD' });
        const gbp = view.getByRole('radio', { name: 'GBP' });

        fireEvent.keyDown(usd, { key: 'ArrowLeft' });
        expect(onChange).toHaveBeenLastCalledWith('gbp');
        expect(document.activeElement).toBe(gbp);

        fireEvent.keyDown(gbp, { key: 'ArrowRight' });
        expect(onChange).toHaveBeenLastCalledWith('usd');
        expect(document.activeElement).toBe(usd);
    });

    it('moves to the first and last options with Home and End', () => {
        const onChange = vi.fn();
        const view = renderSwitch({ onChange });
        const eur = view.getByRole('radio', { name: 'EUR' });
        const usd = view.getByRole('radio', { name: 'USD' });
        const gbp = view.getByRole('radio', { name: 'GBP' });

        fireEvent.keyDown(eur, { key: 'Home' });
        expect(onChange).toHaveBeenLastCalledWith('usd');
        expect(document.activeElement).toBe(usd);

        fireEvent.keyDown(eur, { key: 'End' });
        expect(onChange).toHaveBeenLastCalledWith('gbp');
        expect(document.activeElement).toBe(gbp);
    });
});
