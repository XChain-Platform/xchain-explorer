// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    OPEN_SETTINGS_EVENT,
    SettingsMenu,
} from '../../src/shell/SettingsMenu.jsx';
import { PREFERENCES, setPreference } from '../../src/shell/preferences.js';

function memoryStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
    };
}

afterEach(() => cleanup());

describe('settings menu', () => {
    it('opens from the gear and lists every preference in order with an icon', () => {
        render(<SettingsMenu storage={memoryStorage()} />);

        const trigger = screen.getByRole('button', { name: 'Settings' });
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(trigger);

        const panel = screen.getByRole('dialog', { name: 'Settings' });
        const rows = [...panel.querySelectorAll('[data-preference]')];
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(rows.map((row) => row.dataset.preference)).toEqual(
            PREFERENCES.map(({ key }) => key),
        );
        expect(rows.map((row) => row.querySelector('svg') !== null)).toEqual(
            PREFERENCES.map(() => true),
        );
        expect(PREFERENCES.map(({ label }) => within(panel).getByText(label).textContent)).toEqual(
            PREFERENCES.map(({ label }) => label),
        );
        expect(within(panel).getAllByRole('combobox')).toHaveLength(PREFERENCES.length);
        expect(screen.queryByRole('heading', { name: 'Settings' })).toBeNull();
    });

    it('shows an icon before every option label in every dropdown', () => {
        render(<SettingsMenu storage={memoryStorage()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

        PREFERENCES.forEach((preference) => {
            const control = screen.getByRole('combobox', { name: preference.label });
            fireEvent.click(control);
            const options = within(
                screen.getByRole('listbox', { name: preference.label }),
            ).getAllByRole('option');

            expect(options).toHaveLength(preference.options.length);
            options.forEach((entry, index) => {
                const iconSlot = entry.firstElementChild;
                expect(iconSlot?.getAttribute('aria-hidden')).toBe('true');
                expect(iconSlot?.nextElementSibling?.textContent).toBe(
                    preference.options[index].label,
                );
                expect(
                    iconSlot?.querySelector('svg, img, [data-settings-option-tile]'),
                ).toBeTruthy();
            });
            fireEvent.click(control);
        });
    });

    it('shows the narrow dollar symbol beside US Dollar', () => {
        render(<SettingsMenu storage={memoryStorage()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        fireEvent.click(screen.getByRole('combobox', { name: 'Preferred fiat' }));

        const dollars = screen.getByRole('option', { name: 'US Dollar' });
        expect(dollars.firstElementChild?.textContent).toBe('$');
        expect(dollars.firstElementChild?.nextElementSibling?.textContent).toBe('US Dollar');
    });

    it('shows all three networks with icons', () => {
        render(<SettingsMenu storage={memoryStorage()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        fireEvent.click(screen.getByRole('combobox', { name: 'Network' }));

        const options = within(screen.getByRole('listbox', { name: 'Network' }))
            .getAllByRole('option');
        expect(options.map((entry) => entry.textContent)).toEqual([
            'Mainnet', 'Testnet', 'Regtest',
        ]);
        expect(options.every((entry) => (
            entry.firstElementChild?.querySelectorAll('svg').length === 1
        ))).toBe(true);
    });

    it('uses a dropdown for network, remembers the choice and navigates home', () => {
        const storage = memoryStorage();
        const navigate = vi.fn();
        setPreference('network', 'testnet', storage);
        render(<SettingsMenu storage={storage} navigate={navigate} />);

        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        const network = screen.getByRole('combobox', { name: 'Network' });
        fireEvent.click(network);
        fireEvent.click(screen.getByRole('option', { name: 'Mainnet' }));

        expect(navigate).toHaveBeenCalledWith('/Mainnet');
        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    });

    it('closes when the active network changes externally', () => {
        const storage = memoryStorage();
        const { rerender } = render(
            <SettingsMenu network="mainnet" storage={storage} />,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();

        rerender(<SettingsMenu network="testnet" storage={storage} />);

        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    });

    it('opens from the window event and closes on Escape', () => {
        render(<SettingsMenu storage={memoryStorage()} />);

        fireEvent(window, new Event(OPEN_SETTINGS_EVENT));
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    });

    it('applies a color mode immediately and closes on an outside press', () => {
        render(<SettingsMenu storage={memoryStorage()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

        fireEvent.click(screen.getByRole('combobox', { name: 'Theme' }));
        fireEvent.click(screen.getByRole('option', { name: 'Dark' }));
        expect(document.documentElement.getAttribute('data-xc-theme')).toBe('dark');
        expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();

        fireEvent.pointerDown(document.body);
        expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull();
    });
});
