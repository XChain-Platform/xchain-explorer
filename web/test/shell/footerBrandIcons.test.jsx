// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Footer } from '../../src/shell/Footer.jsx';

afterEach(cleanup);

describe('footer brand icons', () => {
    it.each([
        ['X', 'x'],
        ['Telegram', 'telegram'],
        ['GitHub', 'github'],
    ])('renders the %s brand mark with its accessible label', (label, brand) => {
        render(<Footer network="testnet" />);

        const socialButton = screen.getByRole('link', { name: label });
        expect(socialButton.getAttribute('aria-label')).toBe(label);
        expect(socialButton.querySelector(`svg[data-brand="${brand}"]`)).toBeTruthy();
    });
});
