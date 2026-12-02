// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const USAGE = 'Usage: node web/tools/reloadGuard.mjs snapshot <out.json> <url> [url ...] | compare <before.json> <after.json>';

export async function snapshotStatuses(urls, { fetch }) {
    const statuses = {};

    for (const url of urls) {
        try {
            const response = await fetch(url, { method: 'GET', redirect: 'manual' });
            statuses[url] = response.status;
        } catch {
            statuses[url] = 'error';
        }
    }

    return statuses;
}

export function compareStatuses(before, after) {
    const urls = [
        ...Object.keys(before),
        ...Object.keys(after).filter((url) => !Object.hasOwn(before, url))
    ];
    const changed = [];

    for (const url of urls) {
        const beforeStatus = Object.hasOwn(before, url) ? before[url] : null;
        const afterStatus = Object.hasOwn(after, url) ? after[url] : null;

        if (beforeStatus !== afterStatus) {
            changed.push({ url, before: beforeStatus, after: afterStatus });
        }
    }

    return { ok: changed.length === 0, changed };
}

function usage(write) {
    write(`${USAGE}\n`);
    return 2;
}

export async function run(argv, { fetch, write }) {
    const [command, ...args] = argv;

    if (command === 'snapshot') {
        const [outputPath, ...urls] = args;
        if (!outputPath || urls.length === 0) {
            return usage(write);
        }

        const statuses = await snapshotStatuses(urls, { fetch });
        await writeFile(outputPath, `${JSON.stringify({ statuses }, null, 2)}\n`);
        for (const url of urls) {
            write(`RELOAD GUARD SNAPSHOT ${url} ${statuses[url]}\n`);
        }
        return 0;
    }

    if (command === 'compare') {
        if (args.length !== 2) {
            return usage(write);
        }

        const [beforePath, afterPath] = args;
        const before = JSON.parse(await readFile(beforePath, 'utf8')).statuses;
        const after = JSON.parse(await readFile(afterPath, 'utf8')).statuses;
        const result = compareStatuses(before, after);

        if (result.ok) {
            write('RELOAD GUARD OK\n');
            return 0;
        }

        for (const change of result.changed) {
            write(`RELOAD GUARD CHANGED ${change.url}: ${change.before} -> ${change.after}\n`);
        }
        return 1;
    }

    return usage(write);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    process.exitCode = await run(process.argv.slice(2), {
        fetch: globalThis.fetch,
        write: (text) => process.stdout.write(text)
    });
}
