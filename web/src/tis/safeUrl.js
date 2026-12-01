/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

export function safeUrl(value, isFilePath) {
    if (typeof value !== 'string') {
        return null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }

    if (/^https:\/\//i.test(trimmed)) {
        try {
            const url = new URL(trimmed);
            return url.protocol === 'https:' ? url.href : null;
        } catch {
            return null;
        }
    }

    const isAbsoluteFilePath = trimmed.startsWith('/') &&
        !trimmed.startsWith('//') &&
        !/[:\\\s]/.test(trimmed);

    if (isAbsoluteFilePath &&
        typeof isFilePath === 'function' &&
        isFilePath(trimmed) === true) {
        return trimmed;
    }

    return null;
}
