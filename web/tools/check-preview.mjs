// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { pathToFileURL } from 'node:url';

import { CSP } from './csp.mjs';

function header(response, name) {
    return response?.headers?.get?.(name) ?? null;
}

function successful(response) {
    if (typeof response?.ok === 'boolean') return response.ok;
    return response?.status >= 200 && response.status < 300;
}

function retryDelay(response) {
    const value = header(response, 'Retry-After');
    const seconds = value === null || value.trim() === '' ? NaN : Number(value);
    return Math.min(120, Math.max(0, Number.isFinite(seconds) ? seconds : 1)) * 1000;
}

async function request(url, fetch, sleep) {
    let response;

    for (let retries = 0; retries <= 3; retries += 1) {
        response = await fetch(url);
        if (response?.status !== 429 || retries === 3) return response;
        await sleep(retryDelay(response));
    }

    return response;
}

function firstAssetScript(html) {
    const tags = String(html).matchAll(/<script\b[^>]*>/gi);

    for (const tag of tags) {
        const attribute = tag[0].match(/\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
        const source = attribute?.[1] ?? attribute?.[2] ?? attribute?.[3];
        if (typeof source === 'string' && /^\/assets\/[^/?#]+\.js$/.test(source)) {
            return source;
        }
    }

    return null;
}

async function readJson(response) {
    try {
        return await response.json();
    } catch {
        return null;
    }
}

export async function checkPreview(base, { fetch, sleep, csp }) {
    const root = String(base).replace(/\/+$/, '');
    const failures = [];
    let page;

    try {
        page = await request(`${root}/`, fetch, sleep);
    } catch {
        page = null;
    }

    if (!successful(page)) {
        failures.push('preview root request failed');
    } else {
        if (header(page, 'Content-Security-Policy') !== csp) {
            failures.push('content security policy mismatch');
        }

        const robots = header(page, 'X-Robots-Tag') ?? '';
        if (!/(^|[\s,])noindex(?=$|[\s,])/i.test(robots)) {
            failures.push('robots noindex missing');
        }

        let source = null;
        try {
            source = firstAssetScript(await page.text());
        } catch {
            source = null;
        }

        if (source === null) {
            failures.push('asset script missing');
        } else {
            let script;
            try {
                script = await request(`${root}${source}`, fetch, sleep);
            } catch {
                script = null;
            }

            if (!successful(script)) {
                failures.push('asset script request failed');
            } else if (!(header(script, 'Content-Type') ?? '').toLowerCase().includes('javascript')) {
                failures.push('asset script content type is not javascript');
            }
        }
    }

    let themes;
    try {
        themes = await request(`${root}/themes/index.json`, fetch, sleep);
    } catch {
        themes = null;
    }

    if (!successful(themes) || !Array.isArray(await readJson(themes))) {
        failures.push('theme index is not a JSON array');
    }

    let network;
    try {
        network = await request(`${root}/TBTC/api/network`, fetch, sleep);
    } catch {
        network = null;
    }

    const networkBody = successful(network) ? await readJson(network) : null;
    if (!Number.isFinite(networkBody?.network?.block)) {
        failures.push('network block is not a finite number');
    }

    return { ok: failures.length === 0, failures };
}

async function main() {
    const [base, ...extra] = process.argv.slice(2);
    if (!base || extra.length > 0) {
        process.stderr.write('Usage: node web/tools/check-preview.mjs <base>\n');
        process.exitCode = 2;
        return;
    }

    const result = await checkPreview(base, {
        fetch: globalThis.fetch,
        sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
        csp: CSP,
    });

    if (result.ok) {
        process.stdout.write('PREVIEW CHECK OK\n');
        return;
    }

    for (const failure of result.failures) {
        process.stderr.write(`PREVIEW CHECK FAILED: ${failure}\n`);
    }
    process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
    });
}
