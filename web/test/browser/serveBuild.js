// Copyright (c) 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// Serves a built web app and canned API answers on a loopback port.
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
};

const isFile = (path) => stat(path).then((entry) => entry.isFile(), () => false);

export async function serveBuild(dir, answer) {
    const server = createServer(async (request, response) => {
        const url = new URL(request.url, 'http://127.0.0.1');
        if (/^\/[A-Z]+\/(api|explorer)\//.test(url.pathname)) {
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(JSON.stringify(answer(url)));
            return;
        }
        let file = join(dir, normalize(decodeURIComponent(url.pathname)));
        if (!await isFile(file)) file = join(dir, 'index.html');
        response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
        response.end(await readFile(file));
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    return {
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => new Promise((done) => {
            server.closeAllConnections();
            server.close(done);
        }),
    };
}
