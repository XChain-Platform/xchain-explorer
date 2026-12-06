// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function createFetchCounter(respond) {
    const recordedUrls = [];

    async function fetch(input, init) {
        const url = typeof Request !== 'undefined' && input instanceof Request
            ? input.url
            : String(input);

        recordedUrls.push(url);

        let answer;
        try {
            answer = await respond(url, init);
        } catch (cause) {
            throw new Error(`Fetch responder failed for ${url}`, { cause });
        }

        if (answer == null) {
            throw new Error(`Fetch responder returned no response for ${url}`);
        }

        if (answer instanceof Response) {
            return answer;
        }

        const { status = 200, body, headers } = answer;
        const responseHeaders = new Headers(headers);
        responseHeaders.set('content-type', 'application/json');

        return new Response(JSON.stringify(body), {
            status,
            headers: responseHeaders
        });
    }

    function count() {
        return recordedUrls.length;
    }

    function urls() {
        return [...recordedUrls];
    }

    function repeats() {
        const counts = new Map();

        for (const url of recordedUrls) {
            counts.set(url, (counts.get(url) || 0) + 1);
        }

        return [...counts]
            .filter(([, occurrences]) => occurrences > 1)
            .map(([url]) => url);
    }

    function reset() {
        recordedUrls.length = 0;
    }

    return { fetch, count, urls, repeats, reset };
}
