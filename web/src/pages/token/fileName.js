// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { fileLabel } from '../action/fileContent.js';

async function loadFileName(client, coin, index) {
    const action = await client.read('action', { COIN: coin, INDEX: index });
    if (action?.action !== 'FILE' || typeof action.name !== 'string') return null;
    return fileLabel(action.name.trim()) || null;
}

// Reads the name of a FILE action, or null when it has none or cannot be read.
// A name is read once per page, so coming back to the tab asks for nothing.
export function fileNameReader(client) {
    const names = new Map();
    return (coin, index) => {
        const key = `${coin}:${index}`;
        if (!names.has(key)) {
            names.set(key, loadFileName(client, coin, index).catch(() => null));
        }
        return names.get(key);
    };
}
