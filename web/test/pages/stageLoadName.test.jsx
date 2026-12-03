// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OverviewTab } from '../../src/pages/token/OverviewTab.jsx';

afterEach(cleanup);

it('uses the visible stage load text as the accessible name', () => {
    const view = render(<OverviewTab
        tis={{ html: '<main>Interactive content</main>' }}
        readText={vi.fn()}
    />);

    expect(view.getByRole('button', { name: 'Load interactive content' })).toBeTruthy();
});
