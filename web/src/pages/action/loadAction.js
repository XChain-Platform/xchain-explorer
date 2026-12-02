// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export async function loadAction(client, coin, index) {
    let action;
    try {
        action = await client.read('action', { COIN: coin, INDEX: index });
    } catch (error) {
        if (error?.status === 404 || error?.status === 400) return { miss: true };
        throw error;
    }

    if (action === null || typeof action !== 'object' || Array.isArray(action)
        || action.action_index == null) {
        return { miss: true };
    }

    return {
        miss: false,
        action,
        credits: action.credits ?? [],
        debits: action.debits ?? [],
        escrows: action.escrows ?? [],
    };
}

export async function loadActionProof(client, coin, index) {
    return client.read('actionProof', { COIN: coin, INDEX: index });
}
