// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const LETTERS = '023456789acdefgh';

/** Gives every word a Bitcoin testnet address of its own, right in length and characters only. */
export function fakeAddress(word) {
    const code = [...new TextEncoder().encode(word)]
        .map((byte) => LETTERS[byte >> 4] + LETTERS[byte & 15]).join('');
    return `tb1q${code.padStart(38, 'q')}`;
}
