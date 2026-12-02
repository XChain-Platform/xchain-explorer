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

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RowsPill } from '../../src/pages/home/RowsPill.jsx';
import { setPreference } from '../../src/shell/preferences.js';

const stylesheetPath = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../src/pages/home/rowsPill.module.css',
);

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    cleanup();
});

describe('RowsPill', () => {
    it('shows the fallback row count and accessible name', () => {
        render(<RowsPill />);

        const button = screen.getByRole('button', { name: 'Rows per page: 25' });
        expect(button.textContent).toBe('25 rows');
    });

    it('updates when the stored row preference changes', () => {
        render(<RowsPill />);

        act(() => {
            expect(setPreference('rows', 100)).toBe(true);
        });

        const button = screen.getByRole('button', { name: 'Rows per page: 100' });
        expect(button.textContent).toBe('100 rows');
    });

    it('dispatches one settings event when clicked', () => {
        const opened = vi.fn();
        window.addEventListener('xchain-explorer:open-settings', opened);
        render(<RowsPill />);

        fireEvent.click(screen.getByRole('button', { name: 'Rows per page: 25' }));

        window.removeEventListener('xchain-explorer:open-settings', opened);
        expect(opened).toHaveBeenCalledOnce();
    });

    it('renders one icon svg', () => {
        render(<RowsPill />);

        const button = screen.getByRole('button', { name: 'Rows per page: 25' });
        expect(button.querySelectorAll('svg')).toHaveLength(1);
    });

    it('contains no hexadecimal color literals', () => {
        const stylesheet = readFileSync(stylesheetPath, 'utf8');

        expect(stylesheet).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    });
});
