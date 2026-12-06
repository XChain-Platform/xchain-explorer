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
import { cleanup, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChainStatTile } from '../../../src/parts/landing/ChainStatTile.jsx';
import styles from '../../../src/parts/landing/chainStatTile.module.css';

const stylesheet = readFileSync(
    'web/src/parts/landing/chainStatTile.module.css',
    'utf8',
);

function TestIcon({ size, ...props }) {
    return <svg data-testid="tile-icon" width={size} height={size} {...props} />;
}

const lines = [
    { coin: 'TBTC', value: '165,028', note: 'just now' },
    { coin: 'TLTC', value: '5,109,345', tone: 'success' },
    { coin: 'TDOGE', value: '3 behind', tone: 'warning' },
];

afterEach(cleanup);

describe('ChainStatTile', () => {
    it('renders its label, icon, big value, and chain lines in order', () => {
        const view = render(
            <ChainStatTile
                icon={TestIcon}
                label="Blocks indexed"
                value="554,361"
                lines={lines}
            />,
        );

        expect(view.getByText('Blocks indexed')).toBeTruthy();
        expect(view.getByText('554,361')).toBeTruthy();
        expect(view.getByTestId('tile-icon').getAttribute('width')).toBe('14');
        expect(view.getAllByRole('listitem').map((line) => (
            within(line).getByText(/Bitcoin|Litecoin|Dogecoin/).textContent
        ))).toEqual(['Bitcoin', 'Litecoin', 'Dogecoin']);
        expect(view.container.querySelector(`.${styles.unit}`)).toBeNull();
        expect(view.container.querySelector(`.${styles.description}`)).toBeNull();
    });

    it('omits the big value when value is null', () => {
        const view = render(
            <ChainStatTile icon={TestIcon} label="Sync" lines={lines} />,
        );

        expect(view.queryByText('554,361')).toBeNull();
        expect(view.container.querySelector(`.${styles.value}`)).toBeNull();
    });

    it('renders a unit beside the value and a description below it', () => {
        const view = render(
            <ChainStatTile
                icon={TestIcon}
                label="Valid stakes"
                value="18"
                unit="of 20 rows"
                description="These are the validator set; 6 have since deactivated."
            />,
        );
        const value = view.getByText('18');
        const unit = view.getByText('of 20 rows');

        expect(value.parentElement).toBe(unit.parentElement);
        expect(value.nextElementSibling).toBe(unit);
        expect(view.getByText(
            'These are the validator set; 6 have since deactivated.',
        )).toBeTruthy();
    });

    it('renders children between the label and description without a big value', () => {
        const view = render(
            <ChainStatTile
                icon={TestIcon}
                label="Token polls by chain"
                description="Polls created across indexed chains."
                window="all time"
            >
                <div data-testid="chain-polls">Chain poll split</div>
            </ChainStatTile>,
        );
        const tile = view.container.firstElementChild;
        const children = [...tile.children];

        expect(children[0].textContent).toBe('Token polls by chain');
        expect(children[1]).toBe(view.getByTestId('chain-polls'));
        expect(children[2]).toBe(view.getByText('Polls created across indexed chains.'));
        expect(children[3]).toBe(view.getByText('all time').parentElement);
        expect(view.container.querySelector(`.${styles.value}`)).toBeNull();
    });

    it('renders no children slot element by default', () => {
        const view = render(
            <ChainStatTile icon={TestIcon} label="Token polls by chain" />,
        );

        expect(view.container.firstElementChild.children).toHaveLength(1);
    });

    it('keeps the value and unit together when the tile narrows', () => {
        const figureRule = stylesheet.match(/\.figure\s*\{(?<declarations>[^}]*)\}/u)
            ?.groups?.declarations;

        expect(figureRule).toContain('flex-wrap: nowrap;');
        expect(figureRule).toContain('white-space: nowrap;');
        expect(figureRule).not.toMatch(/flex-wrap:\s*wrap;/u);
    });

    it('keeps a note beside its value and applies success and warning tones', () => {
        const view = render(
            <ChainStatTile icon={TestIcon} label="Chain tip" lines={lines} />,
        );
        const renderedLines = view.getAllByRole('listitem');
        const bitcoinValue = within(renderedLines[0]).getByText('165,028');
        const litecoinValue = within(renderedLines[1]).getByText('5,109,345');
        const dogecoinValue = within(renderedLines[2]).getByText('3 behind');

        expect(bitcoinValue.nextElementSibling?.textContent).toBe('just now');
        expect(litecoinValue.classList.contains(styles.success)).toBe(true);
        expect(dogecoinValue.classList.contains(styles.warning)).toBe(true);
        expect(bitcoinValue.classList.contains(styles.success)).toBe(false);
        expect(bitcoinValue.classList.contains(styles.warning)).toBe(false);
    });

    it('renders the window chip only when a window is set', () => {
        const withWindow = render(
            <ChainStatTile
                icon={TestIcon}
                label="Average block time"
                window="last 100 blocks"
            />,
        );

        expect(withWindow.getByText('last 100 blocks')).toBeTruthy();
        withWindow.unmount();

        const withoutWindow = render(
            <ChainStatTile icon={TestIcon} label="Average block time" />,
        );
        expect(withoutWindow.queryByText('last 100 blocks')).toBeNull();
        expect(withoutWindow.container.querySelector(`.${styles.window}`)).toBeNull();
    });

    it('replaces chain lines with a busy Loading state', () => {
        const view = render(
            <ChainStatTile
                icon={TestIcon}
                label="Sync"
                unit="of 20 rows"
                description="Validator set details"
                lines={lines}
                loading
            />,
        );
        const loading = view.getByText('Loading');

        expect(loading.getAttribute('aria-busy')).toBe('true');
        expect(view.queryAllByRole('listitem')).toHaveLength(0);
        expect(view.queryByText('Bitcoin')).toBeNull();
        expect(view.queryByText('of 20 rows')).toBeNull();
        expect(view.queryByText('Validator set details')).toBeNull();
    });
});
