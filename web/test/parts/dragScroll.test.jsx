// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useDragScroll } from '../../src/parts/useDragScroll.js';

function DragStrip({ onClick }) {
    const ref = useRef(null);
    useDragScroll(ref);
    return (
        <div ref={ref} data-testid="strip">
            <button type="button" onClick={onClick}>Overview</button>
        </div>
    );
}

function renderStrip(onClick = vi.fn()) {
    const view = render(<DragStrip onClick={onClick} />);
    const strip = view.getByTestId('strip');
    Object.defineProperty(strip, 'scrollLeft', {
        configurable: true,
        writable: true,
        value: 100,
    });
    return { ...view, strip, onClick };
}

function dispatchPointer(element, type, options) {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: options.button ?? 0,
        clientX: options.clientX ?? 0,
    });
    Object.defineProperties(event, {
        pointerId: { value: options.pointerId },
        pointerType: { value: options.pointerType },
    });
    fireEvent(element, event);
}

afterEach(cleanup);

describe('useDragScroll', () => {
    it('scrolls on a mouse drag and swallows the following click', () => {
        const { getByRole, strip, onClick } = renderStrip();
        strip.setPointerCapture = vi.fn();

        dispatchPointer(strip, 'pointerdown', {
            pointerId: 1,
            pointerType: 'mouse',
            button: 0,
            clientX: 100,
        });
        dispatchPointer(strip, 'pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            clientX: 40,
        });

        expect(strip.scrollLeft).toBe(160);
        expect(strip.getAttribute('data-dragging')).toBe('true');
        expect(strip.setPointerCapture).toHaveBeenCalledWith(1);

        dispatchPointer(strip, 'pointerup', { pointerId: 1, pointerType: 'mouse' });
        fireEvent.click(getByRole('button', { name: 'Overview' }));

        expect(strip.hasAttribute('data-dragging')).toBe(false);
        expect(onClick).not.toHaveBeenCalled();
    });

    it('keeps a short mouse movement as a click', () => {
        const { getByRole, strip, onClick } = renderStrip();

        dispatchPointer(strip, 'pointerdown', {
            pointerId: 2,
            pointerType: 'mouse',
            button: 0,
            clientX: 100,
        });
        dispatchPointer(strip, 'pointermove', {
            pointerId: 2,
            pointerType: 'mouse',
            clientX: 97,
        });
        dispatchPointer(strip, 'pointerup', { pointerId: 2, pointerType: 'mouse' });
        fireEvent.click(getByRole('button', { name: 'Overview' }));

        expect(strip.scrollLeft).toBe(100);
        expect(onClick).toHaveBeenCalledOnce();
    });

    it('leaves touch dragging to native scrolling', () => {
        const { strip } = renderStrip();

        dispatchPointer(strip, 'pointerdown', {
            pointerId: 3,
            pointerType: 'touch',
            button: 0,
            clientX: 100,
        });
        dispatchPointer(strip, 'pointermove', {
            pointerId: 3,
            pointerType: 'touch',
            clientX: 40,
        });
        dispatchPointer(strip, 'pointerup', { pointerId: 3, pointerType: 'touch' });

        expect(strip.scrollLeft).toBe(100);
        expect(strip.hasAttribute('data-dragging')).toBe(false);
    });
});
