// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoadingState } from '../../src/shell/PageState.jsx';

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('boot loader', () => {
    it('waits 250ms before showing the logo and progress bar', async () => {
        vi.useFakeTimers();
        const { container } = render(<LoadingState rows={8} />);

        expect(screen.getByRole('region', { name: 'Loading page' })).toBeTruthy();
        expect(container.querySelector('img')).toBeNull();
        expect(screen.queryByRole('progressbar')).toBeNull();
        expect(container.querySelector('[class*="skeleton" i]')).toBeNull();

        await act(async () => {
            await vi.advanceTimersByTimeAsync(249);
        });
        expect(container.querySelector('img')).toBeNull();
        expect(screen.queryByRole('progressbar')).toBeNull();
        expect(container.querySelector('[class*="skeleton" i]')).toBeNull();

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1);
        });

        expect(container.querySelector('img')?.getAttribute('src')).toContain('xchain-boot-logo');
        expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy();
        expect(container.querySelector('[class*="skeleton" i]')).toBeNull();
    });
});
