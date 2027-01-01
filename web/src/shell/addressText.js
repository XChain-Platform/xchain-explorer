// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const ADDRESS = /^(?:[123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz]{26,62}|(?:bc1|tb1|bcrt1|ltc1|tltc1)[ac-hj-np-z02-9]{8,87})$/i;

// Says whether a text has the shape of an address on any chain.
export function isAddressText(text) {
    return ADDRESS.test(text);
}
