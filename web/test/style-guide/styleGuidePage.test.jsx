// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    cleanup, render, screen, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Router } from '../../src/shell/Router.jsx';
import { StyleGuidePage } from '../../src/style-guide/StyleGuidePage.jsx';
import explorerRules from '../../src/style-guide/explorerRules.json';

afterEach(cleanup);

describe('StyleGuidePage', () => {
    it('is registered as the default /styleguide route', () => {
        window.history.replaceState(null, '', '/styleguide');
        render(<Router config={{ defaultNetwork: 'testnet', legacyBase: '/legacy' }} />);

        const heading = screen.getByRole('heading', { name: 'Style guide' });
        const pageHeader = heading.closest('header');
        expect(pageHeader).not.toBeNull();
        expect(within(pageHeader).getByText('XChain Explorer')).toBeTruthy();
    });

    it('renders every Explorer rule in both themes', () => {
        expect(explorerRules.rules.length).toBeGreaterThan(0);

        const view = render(<StyleGuidePage />);

        for (const rule of explorerRules.rules) {
            const renderedRule = view.container.querySelector(`[data-rule-id="${rule.id}"]`);
            expect(renderedRule).not.toBeNull();
            expect(renderedRule.querySelectorAll('[data-theme-preview]')).toHaveLength(2);
            expect(renderedRule.querySelector('[data-theme-preview="light"]')).not.toBeNull();
            expect(renderedRule.querySelector('[data-theme-preview="dark"]')).not.toBeNull();
        }
    });
});
