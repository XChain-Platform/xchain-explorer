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
import LandingSection, {
    order, sections, sortDemos,
} from '../../src/style-guide/sections/LandingSection.jsx';

afterEach(cleanup);

describe('landing style-guide section', () => {
    it('exports the order 75 section catalogue', () => {
        expect(order).toBe(75);
        expect(sections).toEqual([
            { id: 'landing-parts', title: 'Landing parts' },
        ]);
    });

    it('renders its heading and empty state', () => {
        render(<LandingSection demoModules={{}} />);

        expect(screen.getByRole('heading', { level: 2, name: /^Landing parts/ })).toBeTruthy();
        expect(screen.getByText('No landing parts yet.')).toBeTruthy();
    });

    it('sorts demo modules by order and then title before rendering', () => {
        const FirstDemo = () => <p>First demo</p>;
        const SecondDemo = () => <p>Second demo</p>;
        const demoModules = {
            second: { title: 'Zulu', order: 20, default: SecondDemo },
            first: { title: 'Alpha', order: 20, default: FirstDemo },
        };

        expect(sortDemos(demoModules).map(({ title }) => title)).toEqual(['Alpha', 'Zulu']);

        render(<LandingSection demoModules={demoModules} />);

        expect(screen.getAllByText(/demo$/).map((element) => element.textContent))
            .toEqual(['First demo', 'Second demo']);
    });
});
