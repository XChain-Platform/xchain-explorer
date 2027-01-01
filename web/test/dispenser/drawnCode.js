// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import QRCode from 'qrcode';

const rows = (size, dark) => Array.from({ length: size }, (_, y) => (
    Array.from({ length: size }, (__, x) => (dark(x, y) ? '#' : '.')).join('')
));

// Reads the squares of a code back from its drawing.
export function drawnCode(svg) {
    const [, , side] = svg.getAttribute('viewBox').split(' ').map(Number);
    const cells = new Set([...svg.querySelector('path').getAttribute('d')
        .matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => `${x} ${y}`));
    return rows(side - 4, (x, y) => cells.has(`${x} ${y}`));
}

// Names the squares of the code that holds exactly this text.
export function codeOf(text) {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    return rows(modules.size, (x, y) => modules.get(x, y));
}
