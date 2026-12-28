// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { withStatus } from './actionStatus.js';

export async function loadAction(client, coin, index) {
    if (index === null || index === undefined || index === '') return { miss: true };

    let action;
    try {
        action = await client.read('action', { COIN: coin, INDEX: index }, {
            query: { view: 'summary' },
        });
    } catch (error) {
        if (error?.status === 404) {
            try {
                action = await client.read('action', { COIN: coin, INDEX: index });
                if (action && typeof action === 'object') action = { ...action, legacy: true };
            } catch (fallbackError) {
                if (fallbackError?.status === 404 || fallbackError?.status === 400) return { miss: true };
                throw fallbackError;
            }
        } else if (error?.status === 400) return { miss: true };
        else throw error;
    }

    if (action === null || typeof action !== 'object' || Array.isArray(action)
        || action.action_index == null) {
        return { miss: true };
    }

    action = await withStatus(action,
        () => client.read('action', { COIN: coin, INDEX: index }));

    return {
        miss: false,
        action,
        credits: action.credits ?? [],
        debits: action.debits ?? [],
        escrows: action.escrows ?? [],
    };
}

export async function loadActionPayload(client, coin, index) {
    const data = await client.read('action', { COIN: coin, INDEX: index }, {
        query: { view: 'payload' },
    });
    return data?.tx_data ?? null;
}

export async function loadActionProof(client, coin, index) {
    return client.read('actionProof', { COIN: coin, INDEX: index });
}
