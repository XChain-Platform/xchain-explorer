// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const DETAIL_PAGES = new Set(['token', 'address', 'tx']);

export function isDetailMiss(page, { status, body }) {
    if (!DETAIL_PAGES.has(page) || status === 429 || status >= 500) {
        return false;
    }

    if (status === 404) {
        return true;
    }

    if (page === 'address') {
        return status === 400;
    }

    if (page === 'tx' && status === 200) {
        const actions = body?.actions;
        return actions === undefined || (Array.isArray(actions) && actions.length === 0);
    }

    if (page === 'token' && status === 200) {
        if (body?.info === undefined) {
            return true;
        }

        return body.info !== null
            && typeof body.info === 'object'
            && body.info.owner == null;
    }

    return false;
}

export function missFromError(page, error) {
    if (typeof error?.status !== 'number') {
        return false;
    }

    return isDetailMiss(page, { status: error.status, body: error.body });
}
