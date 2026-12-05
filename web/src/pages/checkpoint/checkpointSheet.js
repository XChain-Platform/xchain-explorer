// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { int } from '../../parts/format.js';

const FINGERPRINTS = [
    ['Balances', 'ledger_hash'],
    ['Actions', 'actions_hash'],
    ['Contracts', 'contract_hash'],
    ['Whole state', 'state_root'],
    ['Bitcoin block', 'block_merkle_root'],
];

function shorten(value, head, tail) {
    return value.length <= head + tail
        ? value
        : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

function validatorWeight(weight) {
    if (weight === null) return null;

    const value = Number(weight);
    return Number.isFinite(value) ? int(Math.floor(value)) : null;
}

export function signatureRows(verify) {
    if (!verify || typeof verify !== 'object' || Array.isArray(verify)
        || verify.ok === false || verify.error || !Array.isArray(verify.validators)) {
        return [];
    }

    const signers = new Set(
        (Array.isArray(verify.valid_signers) ? verify.valid_signers : [])
            .map(pubkey => String(pubkey).toLowerCase()),
    );

    return verify.validators.map((validator) => {
        const pubkey = String(validator?.pubkey ?? '');

        return {
            source: validator?.source,
            pubkey,
            key: shorten(pubkey, 10, 8),
            weight: validatorWeight(validator?.weight),
            signed: signers.has(pubkey.toLowerCase()),
        };
    });
}

export function fingerprintRows(record) {
    return FINGERPRINTS.map(([label, name]) => {
        const field = record?.[name];
        const value = field === null || field === undefined || field === ''
            ? null
            : String(field);

        return {
            label,
            name,
            value,
            short: value === null ? null : shorten(value, 12, 8),
        };
    });
}
