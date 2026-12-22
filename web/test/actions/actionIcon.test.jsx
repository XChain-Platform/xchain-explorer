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
import { resolve } from 'node:path';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
    ActionIcon,
    actionIcon,
    normalizeActionType,
} from '../../src/actions/ActionIcon.jsx';

const manifest = JSON.parse(readFileSync(
    resolve(process.cwd(), 'test/fixtures/action-manifest.json'),
    'utf8',
));

afterEach(cleanup);

describe('action icons', () => {
    it.each([
        ['MESSAGE', 'lucide-message-square'],
        ['send', 'lucide-send'],
    ])('renders the own icon for %s instead of the generic icon', (action, iconClass) => {
        const view = render(<ActionIcon action={action} />);
        const icon = view.container.querySelector('svg');

        expect(icon.getAttribute('data-action-icon')).toBe(action.toUpperCase());
        expect(icon.classList.contains(iconClass)).toBe(true);
        expect(icon.classList.contains('lucide-circle-dot')).toBe(false);
    });

    it('normalizes API spellings in one shared resolver', () => {
        expect(normalizeActionType(' order-match ')).toBe('ORDER_MATCH');
        expect(normalizeActionType({ message_type: 'message' })).toBe('MESSAGE');
        expect(normalizeActionType({ primary_action: { action: 'send' } })).toBe('SEND');
    });

    it('resolves every protocol action to a non-generic icon', () => {
        const generic = actionIcon('not-a-protocol-action');
        const missing = Object.keys(manifest.actions).filter((action) => actionIcon(action) === generic);

        expect(missing).toEqual([]);
    });

    it('keeps the generic icon for a truly unknown type', () => {
        const view = render(<ActionIcon action={null} />);
        const icon = view.container.querySelector('svg');

        expect(icon.getAttribute('data-action-icon')).toBe('UNKNOWN');
        expect(icon.classList.contains('lucide-circle-dot')).toBe(true);
    });
});
