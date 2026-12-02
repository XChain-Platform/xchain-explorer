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
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    TIS_EXAMPLE_URL,
    TIS_GUIDE_URL,
} from '../../src/pages/token/EmptyOverview.jsx';
import { OverviewTab } from '../../src/pages/token/OverviewTab.jsx';
import { PublishedInfo } from '../../src/pages/token/PublishedInfo.jsx';

afterEach(cleanup);

const readText = vi.fn();

describe('empty token overview', () => {
    it('guides token owners when nothing is published', () => {
        const view = render(<OverviewTab tis={null} readText={readText} />);

        expect(view.getByRole('heading', { name: 'Token art' })).toBeTruthy();
        expect(view.getByRole('heading', { name: 'Show off this token' })).toBeTruthy();
        expect(view.getByText('Add a description')).toBeTruthy();
        expect(view.getByText('Add a website link')).toBeTruthy();
        expect(view.getByText('Add categories')).toBeTruthy();
        expect(view.getByText('Add files')).toBeTruthy();
        expect(view.getByRole('link', { name: 'How to publish token content' })
            .getAttribute('href')).toBe(TIS_GUIDE_URL);
        expect(view.getByRole('link', { name: 'Read the TIS guide' })
            .getAttribute('href')).toBe(TIS_GUIDE_URL);
        expect(view.getByRole('link', { name: 'See an example file' })
            .getAttribute('href')).toBe(TIS_EXAMPLE_URL);
    });

    it('does not show the stage placeholder when an image is published', () => {
        const view = render(<OverviewTab tis={{
            images: [{ title: 'Cover', data: 'https://media.example/cover.png' }],
        }} readText={readText} />);

        expect(view.queryByRole('heading', { name: 'Token art' })).toBeNull();
    });

    it('does not suggest adding a description when one is published', () => {
        const view = render(<PublishedInfo tis={{ description: 'A token description.' }} />);

        expect(view.queryByText('Add a description')).toBeNull();
    });
});
