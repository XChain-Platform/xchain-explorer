// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect } from 'react';

const DRAG_THRESHOLD = 5;

export function useDragScroll(ref) {
    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;

        let pointerId = null;
        let startX = 0;
        let startScrollLeft = 0;
        let dragging = false;
        let swallowClick = false;

        const endDrag = (event) => {
            if (event.pointerId !== pointerId) return;
            pointerId = null;
            if (dragging) swallowClick = true;
            dragging = false;
            element.removeAttribute('data-dragging');
        };

        const onPointerDown = (event) => {
            if (event.pointerType !== 'mouse' || event.button !== 0) return;
            pointerId = event.pointerId;
            startX = event.clientX;
            startScrollLeft = element.scrollLeft;
            dragging = false;
        };

        const onPointerMove = (event) => {
            if (event.pointerId !== pointerId) return;
            const distance = event.clientX - startX;
            if (!dragging && Math.abs(distance) >= DRAG_THRESHOLD) {
                dragging = true;
                element.setAttribute('data-dragging', 'true');
                element.setPointerCapture?.(event.pointerId);
            }
            if (dragging) element.scrollLeft = startScrollLeft - distance;
        };

        const onClick = (event) => {
            if (!swallowClick) return;
            swallowClick = false;
            event.preventDefault();
            event.stopPropagation();
        };

        element.addEventListener('pointerdown', onPointerDown);
        element.addEventListener('pointermove', onPointerMove);
        element.addEventListener('pointerup', endDrag);
        element.addEventListener('pointercancel', endDrag);
        element.addEventListener('click', onClick, true);

        return () => {
            element.removeAttribute('data-dragging');
            element.removeEventListener('pointerdown', onPointerDown);
            element.removeEventListener('pointermove', onPointerMove);
            element.removeEventListener('pointerup', endDrag);
            element.removeEventListener('pointercancel', endDrag);
            element.removeEventListener('click', onClick, true);
        };
    }, [ref]);
}
