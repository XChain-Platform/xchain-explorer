// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { setPreference } from '../../../src/shell/preferences.js';
import { BlockPending } from '../../../src/templates/details/BlockPending.jsx';

const record = (count) => ({ transactions: Array.from({ length: count }, (_, index) => ({
    tx_hash: `hash-${index}`, action: 'SEND',
})) });

afterEach(() => {
    cleanup();
    window.localStorage.clear();
});

describe('waiting block transactions', () => {
    it.each([10, 40])('draws %i rows a page under the rows setting', (size) => {
        setPreference('rows', size);
        window.history.replaceState(null, '', '/TBTC/block/100');
        const view = render(<BlockPending coin="TBTC" record={record(95)} />);
        const pages = Math.ceil(95 / size);
        expect(view.container.querySelectorAll('tbody tr')).toHaveLength(size);
        expect(screen.getAllByText(`Page 1 of ${pages}`)).toHaveLength(2);

        fireEvent.click(screen.getAllByRole('button', { name: 'Last' })[0]);
        expect(screen.getAllByText(`Page ${pages} of ${pages}`)).toHaveLength(2);
        expect(view.container.querySelectorAll('tbody tr')).toHaveLength(95 - (size * (pages - 1)));
    });

    it('has no pager for a block with no transactions', () => {
        render(<BlockPending coin="TBTC" record={record(0)} />);
        expect(screen.queryByRole('navigation', { name: 'List pages' })).toBeNull();
    });
});
