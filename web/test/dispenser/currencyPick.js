// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fireEvent, screen, within } from '@testing-library/react';

export const sendMenu = () => screen.getByRole('button', { name: /^What to send: / });

/** Opens the drop-down of what to send and names its entries. */
export function openMenu() {
    fireEvent.click(sendMenu());
    return within(screen.getByRole('listbox', { name: 'What to send' })).getAllByRole('option');
}

/** Chooses a coin or token in the drop-down the way a visitor does. */
export function pickCurrency(code) {
    fireEvent.click(openMenu().find((option) => option.title === code));
}
