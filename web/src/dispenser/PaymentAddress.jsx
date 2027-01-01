// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import styles from './paymentAddress.module.css';

const SHOWN_MS = 2000;
const DRAG_PX = 4;

// Tells a drag that marks text from a click, which can still find an older marking in place.
function marksText(event, from) {
    const moved = from && Math.hypot(event.clientX - from.x, event.clientY - from.y) >= DRAG_PX;
    return Boolean(moved && window.getSelection?.()?.isCollapsed === false);
}

/** Shows the whole address to pay to and copies exactly that address on a click. */
export function PaymentAddress({ address, className = '' }) {
    const pressed = useRef(null);
    const [result, setResult] = useState(null);
    const shown = result?.address === address ? result : null;

    useEffect(() => {
        if (!result) return undefined;
        const timer = setTimeout(() => setResult(null), SHOWN_MS);
        return () => clearTimeout(timer);
    }, [result]);

    async function copy(event) {
        if (!event.target.closest('button') && marksText(event, pressed.current)) return;
        let copied = true;
        try {
            await navigator.clipboard.writeText(address);
        } catch {
            copied = false;
        }
        setResult({ address, copied });
    }

    const Icon = shown?.copied ? Check : Copy;
    return (
        // The button inside is the way in for the keyboard and for screen readers.
        <span
            className={`${styles.copyable} ${className}`.trim()}
            title="Copy address"
            onMouseDown={({ clientX, clientY }) => { pressed.current = { x: clientX, y: clientY }; }}
            onClick={copy}
        >
            {address}
            <button className={styles.button} type="button" aria-label="Copy address">
                <Icon size={12} aria-hidden="true" />
            </button>
            <span className={`${styles.result} ${shown?.copied ? styles.copied : ''}`.trim()} role="status">
                {shown ? (shown.copied ? 'Copied' : 'Not copied') : null}
            </span>
        </span>
    );
}
