// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import QRCode from 'qrcode';
import { useId, useState } from 'react';

import { OptionSwitch } from '../parts/landing/OptionSwitch.jsx';
import { paymentLink } from './paymentLink.js';
import styles from './paymentQr.module.css';

const QUIET = 2;
const CONTENTS = Object.freeze([
    { value: 'amount', label: 'Address and amount' },
    { value: 'address', label: 'Address only' },
]);

// Lays out a code, or answers null for a text that no code can hold.
function codeModules(value) {
    try {
        return QRCode.create(String(value), { errorCorrectionLevel: 'M' }).modules;
    } catch {
        return null;
    }
}

function QrCode({ value, holds }) {
    const holdsId = useId();
    const modules = codeModules(value);
    if (!modules) {
        return <p className={`${styles.qr} ${styles.none}`}>The QR code cannot be drawn here. Use the address as text.</p>;
    }
    const side = modules.size + (2 * QUIET);
    const cells = [];

    for (let y = 0; y < modules.size; y += 1) {
        for (let x = 0; x < modules.size; x += 1) {
            if (modules.get(x, y)) cells.push(`M${x} ${y}h1v1h-1z`);
        }
    }

    return (
        <svg
            className={styles.qr}
            width="258"
            height="258"
            viewBox={`${-QUIET} ${-QUIET} ${side} ${side}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label="Payment address QR code"
            aria-describedby={holdsId}
        >
            <desc id={holdsId}>{holds}</desc>
            <rect className={styles.background} x={-QUIET} y={-QUIET} width={side} height={side} />
            <path d={cells.join('')} />
        </svg>
    );
}

/** Keeps what the visitor wants the code to hold while the code itself comes and goes. */
export function useCodeContent() {
    return useState(CONTENTS[0].value);
}

/**
 * Draws the code to pay with and lets the visitor choose what it holds.
 *
 * `amount` is the exact amount of the chain's own coin that the page shows, or null where it
 * shows none. Without one the code holds the address only and says so in the place of the
 * choice. `choice` is what `useCodeContent` returns in the page around it.
 */
export function PaymentQr({ coin, address, amount = null, choice: [content, setContent] }) {
    const link = amount === null ? null : paymentLink(coin, address, amount);
    const withAmount = link !== null && content === 'amount';

    return (
        <>
            <QrCode
                value={withAmount ? link : address}
                holds={withAmount ? 'Holds the address and the amount.' : 'Holds the address only.'}
            />
            <div className={styles.choice}>
                {link === null ? 'This code holds the address only.' : (
                    <OptionSwitch
                        label="What the QR code holds"
                        options={CONTENTS}
                        value={content}
                        onChange={setContent}
                    />
                )}
            </div>
        </>
    );
}
