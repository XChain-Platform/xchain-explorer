// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function fixtureFile(requestPath) {
    const stem = requestPath
        .replace(/[^A-Za-z0-9.-]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 80);
    const hash = crypto.createHash('sha256').update(requestPath).digest('hex').slice(0, 12);

    return `${stem}-${hash}.json`;
}

function retryDelay(response) {
    const value = response.headers?.get('retry-after');
    const seconds = Number(value);

    if (value === null || value === undefined || value.trim() === '' || !Number.isFinite(seconds)) {
        return 1000;
    }
    return Math.min(Math.max(seconds, 0), 120) * 1000;
}

async function requestFixture({ base, requestPath, fetch, sleep }) {
    let retries = 0;

    while (true) {
        let response;
        try {
            response = await fetch(`${base}${requestPath}`);
        } catch (error) {
            throw new Error(`Failed to record fixture for ${requestPath}`, { cause: error });
        }

        if (response.status !== 429) return response;
        if (retries === 5) {
            throw new Error(`Too many retries recording fixture for ${requestPath}`);
        }

        retries += 1;
        await sleep(retryDelay(response));
    }
}

export async function recordFixtures({ base, paths, dir, fetch, sleep, now }) {
    const normalizedBase = base.replace(/\/$/, '');
    const files = [];

    await fs.promises.mkdir(dir, { recursive: true });

    for (const requestPath of paths) {
        const response = await requestFixture({
            base: normalizedBase,
            requestPath,
            fetch,
            sleep,
        });
        let text;
        try {
            text = await response.text();
        } catch (error) {
            throw new Error(`Failed to read fixture response for ${requestPath}`, { cause: error });
        }
        let body;

        try {
            body = JSON.parse(text);
        } catch {
            body = text;
        }

        const fetchedAt = now().toISOString();
        const file = fixtureFile(requestPath);
        const fixture = {
            url: requestPath,
            status: response.status,
            body,
            fetchedAt,
        };

        await fs.promises.writeFile(
            path.join(dir, file),
            JSON.stringify(fixture, null, 2),
        );
        files.push({
            url: requestPath,
            file,
            status: response.status,
            fetchedAt,
        });
    }

    files.sort((left, right) => {
        if (left.url < right.url) return -1;
        if (left.url > right.url) return 1;
        return 0;
    });
    await fs.promises.writeFile(
        path.join(dir, 'manifest.json'),
        JSON.stringify({ files }, null, 2),
    );

    return files;
}

export function checkFixtures({ paths, dir }) {
    let files = [];

    try {
        const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
        files = Array.isArray(manifest.files) ? manifest.files : [];
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }

    const requested = new Set(paths);
    const listed = new Map(files.map((entry) => [entry.url, entry]));
    const missing = paths.filter((requestPath) => {
        const entry = listed.get(requestPath);
        return !entry || !fs.existsSync(path.join(dir, entry.file));
    });
    const unlisted = files
        .filter((entry) => !requested.has(entry.url))
        .map((entry) => entry.url);

    return {
        ok: missing.length === 0,
        missing,
        unlisted,
    };
}
