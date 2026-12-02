// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { useEffect, useRef } from 'react';

export function useDismiss(open, onClose, refs) {
    const onCloseRef = useRef(onClose);
    const refsRef = useRef(refs);

    onCloseRef.current = onClose;
    refsRef.current = refs;

    useEffect(() => {
        if (!open) {
            return undefined;
        }

        function handleKeyDown(event) {
            if (event.key === 'Escape') {
                onCloseRef.current();
            }
        }

        function handlePointerDown(event) {
            const inside = refsRef.current.some(
                (ref) => ref.current && ref.current.contains(event.target),
            );
            if (!inside) {
                onCloseRef.current();
            }
        }

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('pointerdown', handlePointerDown);

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('pointerdown', handlePointerDown);
        };
    }, [open]);
}
