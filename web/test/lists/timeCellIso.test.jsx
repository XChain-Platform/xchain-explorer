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
import { afterEach, describe, expect, it } from 'vitest';

import { timeCell } from '../../src/lists/cells.jsx';

afterEach(cleanup);

function renderTime(value) {
    const cell = timeCell('Time', 'created_at');
    return render(<div>{cell.render({ created_at: value })}</div>).container;
}

describe('timeCell time formats', () => {
    it('renders an ISO string with a date title', () => {
        const time = renderTime('2026-12-21T07:09:47.000Z').querySelector('time');
        expect(time).not.toBeNull();
        expect(time.textContent).not.toBe('–');
        expect(time.getAttribute('title')).toBe('2026-12-21 07:09 UTC');
    });

    it('keeps unix seconds unchanged', () => {
        const time = renderTime(1_704_067_200).querySelector('time');
        expect(time.getAttribute('title')).toBe('2024-01-01 00:00 UTC');
    });

    it('renders the dash for an unparseable string', () => {
        expect(renderTime('not a time').textContent).toBe('–');
    });
});
