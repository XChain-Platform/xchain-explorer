// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function checkPageLoad({ page, expected, small, large }) {
    if (!Array.isArray(small)) {
        throw new TypeError('small must be an array');
    }

    if (!Array.isArray(large)) {
        throw new TypeError('large must be an array');
    }

    const problems = [];

    if (expected !== null) {
        if (small.length !== expected) {
            problems.push(
                `${page}: ${small.length} requests at the small row count, expected ${expected}`
            );
        }

        if (large.length !== expected) {
            problems.push(
                `${page}: ${large.length} requests at the large row count, expected ${expected}`
            );
        }
    }

    if (small.length !== large.length) {
        problems.push(
            `${page}: request count grew from ${small.length} to ${large.length}`
        );
    }

    const reportedUrls = new Set();

    for (const urls of [small, large]) {
        const counts = new Map();

        for (const url of urls) {
            counts.set(url, (counts.get(url) || 0) + 1);
        }

        for (const [url, count] of counts) {
            if (count > 1 && !reportedUrls.has(url)) {
                problems.push(`${page}: ${url} requested ${count} times`);
                reportedUrls.add(url);
            }
        }
    }

    return problems;
}
