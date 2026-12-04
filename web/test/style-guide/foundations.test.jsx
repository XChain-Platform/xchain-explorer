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
    cleanup, fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import IconsSection, {
    EXPLORER_ICONS,
    order as iconsOrder,
    sections as iconSections,
} from '../../src/style-guide/sections/IconsSection.jsx';
import SpacingSection, {
    order as spacingOrder,
    sections as spacingSections,
    SPACING_STEPS,
} from '../../src/style-guide/sections/SpacingSection.jsx';
import TokensSection, {
    order as tokensOrder,
    sections as tokenSections,
    TOKEN_VALUES,
} from '../../src/style-guide/sections/TokensSection.jsx';
import TypographySection, {
    order as typographyOrder,
    sections as typographySections,
    TYPE_SCALE,
} from '../../src/style-guide/sections/TypographySection.jsx';

afterEach(cleanup);

const foundations = [
    {
        Component: TokensSection,
        order: tokensOrder,
        sections: tokenSections,
        id: 'design-tokens',
        title: 'Design tokens',
        frameLabel: 'Explorer design tokens',
        preview: 'design-tokens',
        itemSelector: '[data-token-name]',
        itemCount: 45,
    },
    {
        Component: TypographySection,
        order: typographyOrder,
        sections: typographySections,
        id: 'typography',
        title: 'Typography',
        frameLabel: 'Explorer type scale',
        preview: 'typography',
    },
    {
        Component: SpacingSection,
        order: spacingOrder,
        sections: spacingSections,
        id: 'spacing',
        title: 'Spacing & radii',
        frameLabel: 'Explorer spacing and radii',
        preview: 'spacing-radii',
        itemSelector: '[data-spacing-token]',
        itemCount: 7,
    },
    {
        Component: IconsSection,
        order: iconsOrder,
        sections: iconSections,
        id: 'icons',
        title: 'Icon catalog',
        frameLabel: 'Explorer Lucide icons',
        preview: 'icons',
        itemSelector: '[data-icon-name]',
        itemCount: 128,
    },
];

function loadFrame(frame) {
    const frameDocument = frame.contentDocument;
    Object.defineProperty(frameDocument, 'URL', { configurable: true, value: 'about:srcdoc' });
    class ResizeObserverStub {
        observe() {}
        disconnect() {}
    }
    frame.contentWindow.ResizeObserver = ResizeObserverStub;
    fireEvent.load(frame);
    return frameDocument;
}

describe('style guide foundations', () => {
    it('exports the four foundation modules in order with their section metadata', () => {
        expect(foundations.map((foundation) => foundation.order)).toEqual([10, 11, 12, 13]);
        for (const foundation of foundations) {
            expect(foundation.sections).toEqual([{
                id: foundation.id,
                title: foundation.title,
            }]);
        }
    });

    it.each(foundations)('renders $title with complete guidance and a framed component', async (foundation) => {
        render(<foundation.Component />);

        const heading = screen.getByRole('heading', { name: new RegExp(`^${foundation.title}`) });
        const section = heading.closest('section');
        expect(section?.id).toBe(foundation.id);

        const terms = within(section).getAllByRole('term');
        const definitions = within(section).getAllByRole('definition');
        expect(terms.map((term) => term.textContent)).toEqual([
            'What', 'When', 'When not', 'Sizing', 'Variants', 'Do', "Don't",
        ]);
        expect(definitions).toHaveLength(7);
        expect(definitions.every((definition) => definition.textContent.trim().length > 0)).toBe(true);

        const frame = screen.getByTitle(`${foundation.frameLabel}, Desktop 1280px`);
        expect(frame.getAttribute('width')).toBe('1280');
        const frameDocument = loadFrame(frame);
        await waitFor(() => {
            expect(frameDocument.body.querySelector(
                `[data-foundation-preview="${foundation.preview}"]`,
            )).not.toBeNull();
        });
        if (foundation.itemSelector) {
            expect(frameDocument.body.querySelectorAll(foundation.itemSelector))
                .toHaveLength(foundation.itemCount);
        }
    });

    it('covers every token, type role, spacing step, and Lucide label once', () => {
        expect(TOKEN_VALUES).toHaveLength(45);
        expect(new Set(TOKEN_VALUES.map((token) => token.name)).size).toBe(TOKEN_VALUES.length);
        expect(TOKEN_VALUES.every((token) => token.light && token.dark)).toBe(true);

        expect(TYPE_SCALE.map(({ role, size }) => [role, size])).toEqual([
            ['Page title', '20px'],
            ['Content title', '16px'],
            ['Subheading', '18px'],
            ['Body', '16px'],
            ['Footer heading', '14px'],
        ]);
        expect(SPACING_STEPS.map((step) => step.value)).toEqual([4, 8, 12, 16, 20, 24, 32]);

        const iconNames = EXPLORER_ICONS.map(([name]) => name);
        expect(iconNames).toHaveLength(128);
        expect(new Set(iconNames).size).toBe(iconNames.length);
        expect(iconNames).toEqual([...iconNames].sort());
    });
});
