// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    BigFigure, LandingCard, WindowPill,
} from '../../../src/parts/landing/LandingCard.jsx';
import WindowPillDemo from '../../../src/style-guide/sections/landing/WindowPillDemo.jsx';

const stylesheet = readFileSync('web/src/parts/landing/landingCard.module.css', 'utf8');
const completeHeader = readFileSync('web/src/shell/Router.jsx', 'utf8')
    .split('\n').slice(0, 9).join('\n');

function TestIcon({ size, ...props }) {
    return <svg data-testid="title-icon" width={size} height={size} {...props} />;
}

afterEach(cleanup);

describe('WindowPill', () => {
    it('has a focused style-guide demo with representative text', () => {
        const source = readFileSync(
            'web/src/style-guide/sections/landing/WindowPillDemo.jsx',
            'utf8',
        );
        const demo = WindowPillDemo();
        const pill = demo.props.children;

        expect(source.startsWith(`${completeHeader}\n\n`)).toBe(true);
        expect(pill.type).toBe(WindowPill);
        expect(pill.props.children).toBe('last 24 h');
    });

    it('renders its text beside an svg icon', () => {
        const view = render(<WindowPill>last 24 h</WindowPill>);
        const pill = view.getByText('last 24 h').parentElement;

        expect(pill.textContent).toBe('last 24 h');
        expect(pill.querySelector('svg')).toBeTruthy();
        expect(pill.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    });
});

describe('LandingCard', () => {
    it('renders its title, window, children, and note', () => {
        const view = render(
            <LandingCard
                icon={TestIcon}
                title="Rewards per day"
                window="all 100 full days, UTC"
                note="About 2 rewards on a typical day."
            >
                <div>Chart content</div>
            </LandingCard>,
        );

        expect(view.getByRole('heading', { level: 3, name: 'Rewards per day' })).toBeTruthy();
        expect(view.getByText('all 100 full days, UTC')).toBeTruthy();
        expect(view.getByText('Chart content')).toBeTruthy();
        expect(view.getByText('About 2 rewards on a typical day.')).toBeTruthy();
        expect(view.getByTestId('title-icon').getAttribute('width')).toBe('18');
        expect(view.getByTestId('title-icon').getAttribute('aria-hidden')).toBe('true');
        const windowIcon = view.container.querySelectorAll('svg')[1];
        expect(windowIcon.getAttribute('width')).toBe('12');
        expect(windowIcon.getAttribute('aria-hidden')).toBe('true');
    });

    it('does not render a window pill when window is null', () => {
        const view = render(
            <LandingCard icon={TestIcon} title="Validators">
                <div>Validator content</div>
            </LandingCard>,
        );

        expect(view.queryByText('all 100 full days, UTC')).toBeNull();
        expect(view.container.querySelectorAll('svg')).toHaveLength(1);
    });

    it('applies the hero and caller classes', () => {
        const view = render(
            <LandingCard
                icon={TestIcon}
                title="Rewards per day"
                tone="hero"
                className="caller-class"
            >
                <div>Chart content</div>
            </LandingCard>,
        );
        const card = view.getByRole('heading', { name: 'Rewards per day' }).closest('section');

        expect(card.className).toContain('hero');
        expect(card.classList.contains('caller-class')).toBe(true);
    });

    it('styles the hero with catalogued Explorer tokens', () => {
        const heroRule = stylesheet.match(/\.hero\s*\{(?<declarations>[^}]*)\}/u)
            ?.groups?.declarations;

        expect(heroRule).toContain('border: 1px solid var(--xc-border);');
        expect(heroRule).toContain('background: var(--xc-bg-muted);');
        expect(stylesheet).not.toContain('--xc-hero-border');
        expect(stylesheet).not.toContain('--xc-hero-bg');
    });
});

describe('BigFigure', () => {
    it('renders the value and label', () => {
        const view = render(
            <BigFigure value="83 of 100" label="days had at least one reward" />,
        );

        expect(view.getByText('83 of 100')).toBeTruthy();
        expect(view.getByText('days had at least one reward')).toBeTruthy();
    });
});
