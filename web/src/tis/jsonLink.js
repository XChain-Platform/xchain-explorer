// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { isLinkedDescription, metadataUrl } from './metadataUrl.js';
import { safeUrl } from './safeUrl.js';

// A web address, written with or without http(s). Any other scheme stays text.
const WEB_ADDRESS = /^(?:https?:\/\/|[^\s/:@?#;]+\.[^\s/:@?#;]+\/)/i;

// Splits a description that is the address of a JSON file into the link and
// the plain text after it (its `;hash`), or returns null for anything else.
export function jsonLink(description) {
    if (!isLinkedDescription(description)) return null;
    const text = description.trim();
    if (!WEB_ADDRESS.test(text)) return null;
    const href = safeUrl(metadataUrl(text));
    if (href === null) return null;
    const end = text.includes(';') ? text.indexOf(';') : text.length;
    return { href, address: text.slice(0, end), rest: text.slice(end) };
}
