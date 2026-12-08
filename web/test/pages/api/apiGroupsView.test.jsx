// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import documentedApi from '../../../../docs/openapi.json';
import { ApiGroups } from '../../../src/pages/api/ApiGroups.jsx';

const openapi = {
    paths: {
        blocks: { get: { tags: ['Core'] } },
        token: {
            get: { tags: ['Tokens'] },
            post: { tags: ['Tokens'] },
        },
    },
};

afterEach(cleanup);

describe('ApiGroups', () => {
    it('renders the conventions, summary, group tiles, and live tile', () => {
        render(<ApiGroups openapi={openapi} onPick={() => {}} />);

        for (const title of ['Chain in the path', 'Lists page', 'Errors', 'Live events']) {
            expect(screen.getByRole('heading', { level: 3, name: title })).toBeTruthy();
        }
        const section = document.querySelector('#what-you-can-read');
        expect(within(section).getByRole('heading', { name: 'What you can read' })).toBeTruthy();
        expect(within(section).getByText('3 endpoints in 2 groups')).toBeTruthy();
        expect(within(section).getAllByRole('button')).toHaveLength(3);
        expect(within(screen.getByRole('button', { name: /Core/ })).getByText('1')).toBeTruthy();
        expect(within(screen.getByRole('button', { name: /Tokens/ })).getByText('2')).toBeTruthy();
        expect(screen.getByRole('button', { name: /WebSocket.*live/ })).toBeTruthy();
    });

    it('calls onPick with the selected tag and maps WebSocket to Network', () => {
        const onPick = vi.fn();
        render(<ApiGroups openapi={openapi} onPick={onPick} />);

        fireEvent.click(screen.getByRole('button', { name: /Tokens/ }));
        fireEvent.click(screen.getByRole('button', { name: /WebSocket/ }));

        expect(onPick.mock.calls).toEqual([['Tokens'], ['Network']]);
    });

    it('renders every documented group icon', () => {
        render(<ApiGroups openapi={documentedApi} onPick={() => {}} />);

        expect(screen.getAllByRole('button')).toHaveLength(18);
        expect(screen.getByText('266 endpoints in 17 groups')).toBeTruthy();
        expect(within(screen.getByRole('button', { name: /Governance/ })).getByText('17'))
            .toBeTruthy();
    });
});
