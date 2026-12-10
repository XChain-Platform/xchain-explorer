// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { CSP } from '../../tools/csp.mjs';

const conf = readFileSync(
    resolve('deploy/apache/explorer-beta.xchain.io.conf'),
    'utf8',
);
const secure = conf.match(/<VirtualHost \*:443>([\s\S]*?)<\/VirtualHost>/)?.[1] ?? '';

function proxyPatterns() {
    return [...secure.matchAll(/^\s*ProxyPassMatch\s+(\S+)\s+(\S+)\s*$/gm)]
        .map((match) => ({ pattern: new RegExp(match[1]), target: match[2] }));
}

describe('preview vhost deployment contract', () => {
    it('proxies only the nine coin APIs, icon and relay routes', () => {
        const proxies = proxyPatterns();
        const patterns = proxies.map(({ pattern }) => pattern);

        expect(proxies).toHaveLength(3);
        expect(proxies.every(({ target }) => target === 'http://127.0.0.1:18080')).toBe(true);
        for (const coin of [
            'BTC', 'LTC', 'DOGE', 'TBTC', 'TLTC', 'TDOGE', 'RBTC', 'RLTC', 'RDOGE',
        ]) {
            expect(patterns.some((pattern) => pattern.test(`/${coin}/api/network`))).toBe(true);
        }
        expect(patterns.some((pattern) => pattern.test('/icon/BTC/mainnet/XCHAIN.png'))).toBe(true);
        expect(patterns.some((pattern) => pattern.test('/relay'))).toBe(true);
        expect(patterns.some((pattern) => pattern.test('/XBTC/api/network'))).toBe(false);
        expect(secure).not.toMatch(/^\s*ProxyPass\s+\/(?:\s|$)/m);
    });

    it('serves the app fallback with forwarded HTTPS and no indexing', () => {
        expect(secure).toMatch(/^\s*FallbackResource \/index\.html$/m);
        expect(secure).toMatch(/^\s*RequestHeader set X-Forwarded-Proto "https"$/m);
        expect(secure).toMatch(/^\s*Header always set X-Robots-Tag "noindex"$/m);
    });

    it('keeps all three Cloudflare-related lines', () => {
        expect(secure).toMatch(
            /^\s*Include conf-available\/cloudflare-remoteip\.conf$/m,
        );
        expect(secure).toMatch(
            /<Location "\/">[\s\S]*?^\s*Include conf-available\/cloudflare-origin-allow\.conf$[\s\S]*?<\/Location>/m,
        );
        expect(secure).toMatch(
            /^\s*CustomLog \$\{APACHE_LOG_DIR\}\/explorer-beta\/access\.log combined_peer$/m,
        );
    });

    it('uses the one hardened CSP string', () => {
        const policy = secure.match(
            /^\s*Header always set Content-Security-Policy "([^"]+)"$/m,
        )?.[1];

        expect(policy).toBe(CSP);
        expect(policy).toContain("form-action 'self'");
        expect(policy).toContain('upgrade-insecure-requests');
    });

    it('keeps proxied and revalidated resources out of the one-day cache policy', () => {
        const noCache = secure.match(
            /<FilesMatch "([^"]+)">([\s\S]*?)<\/FilesMatch>/,
        );
        expect(noCache).not.toBeNull();
        const noCachePattern = new RegExp(noCache[1]);
        for (const path of [
            'index.html', 'config.json', 'openapi.json', 'build-info.json',
        ]) {
            expect(noCachePattern.test(path)).toBe(true);
        }
        const themes = secure.match(
            /<LocationMatch "(\^\/themes[^"]+)">([\s\S]*?)<\/LocationMatch>/,
        );
        expect(themes).not.toBeNull();
        const themesPattern = new RegExp(themes[1]);
        expect(themesPattern.test('/themes/light.json')).toBe(true);
        expect(themesPattern.test('/themes/nested/light.json')).toBe(false);
        expect(themes[2]).toContain('Header set Cache-Control "no-cache"');

        const oneDay = [...secure.matchAll(
            /<LocationMatch "([^"]+)">([\s\S]*?)<\/LocationMatch>/g,
        )].find(([, , body]) => body.includes('max-age=86400'));
        expect(oneDay).toBeDefined();
        const oneDayPattern = new RegExp(oneDay[1]);
        for (const path of [
            '/icon/BTC/mainnet/XCHAIN.png', '/relay/status.json', '/RBTC/api/openapi.json',
            '/themes/light.json', '/openapi.json', '/build-info.json',
        ]) {
            expect(oneDayPattern.test(path)).toBe(false);
        }
        expect(oneDayPattern.test('/metadata/tokens.json')).toBe(true);
    });

    it('clears compressed suffix types before assigning content encodings', () => {
        expect(secure).toMatch(
            /^\s*RemoveType \.br \.gz\s+AddEncoding br \.br\s+AddEncoding gzip \.gz$/m,
        );
    });
});
