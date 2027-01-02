// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ActionDetails } from '../../src/actions/ActionDetails.jsx';

const testDir = dirname(fileURLToPath(import.meta.url));

afterEach(cleanup);

describe('ActionDetails', () => {
    it('renders a formatted transfer line with token and address links', () => {
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[
                    { text: 'Sent ' },
                    { amount: '1000.5', tick: 'XCHAIN' },
                    { text: ' from ' },
                    { address: 'tb1qsurce000000000000000000000000000000000' },
                    { text: ' to ' },
                    { address: 'tb1qdest0000000000000000000000000000000000' },
                ]}
            />,
        );
        const line = view.container.firstElementChild;
        const text = 'Sent 1,000.5 XCHAIN from tb1qsurce000000000000000000000000000000000 to tb1qdest0000000000000000000000000000000000';

        const tokenLink = view.getByRole('link', { name: 'XCHAIN' });
        expect(tokenLink.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(tokenLink.previousSibling.textContent).toBe('1,000.5 ');
        expect(view.getByRole('link', { name: 'tb1qsurce000000000000000000000000000000000' }).getAttribute('href'))
            .toBe('/TBTC/address/tb1qsurce000000000000000000000000000000000');
        expect(view.getByRole('link', { name: 'tb1qdest0000000000000000000000000000000000' }).getAttribute('href'))
            .toBe('/TBTC/address/tb1qdest0000000000000000000000000000000000');
        expect(line.textContent).toBe('Sent 1,000.5 XCHAIN from tb1qsu…000000 to tb1qde…000000');
        expect(line.getAttribute('title')).toBe(text);
    });

    it.each([null, ''])('renders a missing amount as only the linked tick: %s', (amount) => {
        const view = render(
            <ActionDetails coin="TBTC" segments={[{ amount, tick: 'XCHAIN' }]} />,
        );

        const link = view.getByRole('link', { name: 'XCHAIN' });
        expect(link.getAttribute('href')).toBe('/TBTC/token/XCHAIN');
        expect(view.container.firstElementChild.textContent).toBe('XCHAIN');
    });

    it('renders an amount without a tick as unlinked text', () => {
        const view = render(
            <ActionDetails coin="TBTC" segments={[{ amount: '5', tick: '' }]} />,
        );

        expect(view.container.firstElementChild.textContent).toBe('5');
        expect(view.queryByRole('link')).toBeNull();
    });

    it('links transaction and action index segments', () => {
        const hash = 'abcdef0123456789';
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[{ tx: hash }, { text: ' #' }, { action_index: 3 }]}
            />,
        );

        expect(view.getByRole('link', { name: hash }).getAttribute('href'))
            .toBe(`/TBTC/tx/${hash}`);
        expect(view.getByRole('link', { name: '3' }).getAttribute('href'))
            .toBe('/TBTC/action/3');
    });

    it.each([null, undefined, ''])('does not link a missing action index: %s', (actionIndex) => {
        const view = render(
            <ActionDetails coin="TBTC" segments={[{ action_index: actionIndex }]} />,
        );

        expect(view.queryByRole('link')).toBeNull();
        expect(view.container.querySelector('a[href*="/action/"]')).toBeNull();
    });

    it('includes badge text in the line text and title', () => {
        const view = render(
            <ActionDetails
                coin="TBTC"
                segments={[{ text: 'Status ' }, { badge: 'Confirmed' }]}
            />,
        );
        const line = view.container.firstElementChild;

        expect(line.textContent).toBe('Status Confirmed');
        expect(line.getAttribute('title')).toBe('Status Confirmed');
    });

    it('ignores unknown segments and renders nothing for a non-array value', () => {
        const unknown = render(<ActionDetails coin="TBTC" segments={[{ other: 1 }]} />);
        expect(unknown.container.firstElementChild.textContent).toBe('');

        cleanup();
        const missing = render(<ActionDetails coin="TBTC" segments={undefined} />);
        expect(missing.container.textContent).toBe('');
        expect(missing.container.firstElementChild).toBeNull();
    });

    it('keeps detail lines on one ellipsized line', async () => {
        const css = await readFile(
            join(testDir, '../../src/actions/actionDetails.module.css'),
            'utf8',
        );

        expect(css).toMatch(/white-space:\s*nowrap/);
        expect(css).toMatch(/text-overflow:\s*ellipsis/);
    });
});
