// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useRef } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useDismiss } from '../../src/shell/useDismiss.js';

function Dismissible({ open, onClose }) {
    const triggerRef = useRef(null);
    const panelRef = useRef(null);
    const missingRef = useRef(null);

    useDismiss(open, onClose, [triggerRef, panelRef, missingRef]);

    return (
        <>
            <button ref={triggerRef} type="button">Open</button>
            <div ref={panelRef}>Panel</div>
        </>
    );
}

afterEach(cleanup);

describe('useDismiss', () => {
    it('closes on Escape', () => {
        const onClose = vi.fn();
        render(<Dismissible open onClose={onClose} />);

        fireEvent.keyDown(document, { key: 'Escape' });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('ignores pointer presses on the panel and trigger', () => {
        const onClose = vi.fn();
        render(<Dismissible open onClose={onClose} />);

        fireEvent.pointerDown(screen.getByText('Panel'));
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Open' }));

        expect(onClose).not.toHaveBeenCalled();
    });

    it('closes on a pointer press outside every ref', () => {
        const onClose = vi.fn();
        render(<Dismissible open onClose={onClose} />);

        fireEvent.pointerDown(document.body);

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not listen while closed', () => {
        const onClose = vi.fn();
        render(<Dismissible open={false} onClose={onClose} />);

        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.pointerDown(document.body);

        expect(onClose).not.toHaveBeenCalled();
    });

    it('removes both listeners when closed', () => {
        const onClose = vi.fn();
        const { rerender } = render(<Dismissible open onClose={onClose} />);
        rerender(<Dismissible open={false} onClose={onClose} />);

        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.pointerDown(document.body);

        expect(onClose).not.toHaveBeenCalled();
    });

    it('removes both listeners on unmount', () => {
        const onClose = vi.fn();
        const { unmount } = render(<Dismissible open onClose={onClose} />);
        unmount();

        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.pointerDown(document.body);

        expect(onClose).not.toHaveBeenCalled();
    });

    it('calls the latest close callback', () => {
        const firstOnClose = vi.fn();
        const latestOnClose = vi.fn();
        const { rerender } = render(<Dismissible open onClose={firstOnClose} />);
        rerender(<Dismissible open onClose={latestOnClose} />);

        fireEvent.keyDown(document, { key: 'Escape' });

        expect(firstOnClose).not.toHaveBeenCalled();
        expect(latestOnClose).toHaveBeenCalledTimes(1);
    });
});
