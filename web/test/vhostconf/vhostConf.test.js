// @vitest-environment node

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const explorerRoot = fileURLToPath(new URL('../../../', import.meta.url));
const conf = readFileSync(
    resolve(explorerRoot, 'deploy/apache/explorer-beta.xchain.io.conf'),
    'utf8'
);
const policy = "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; frame-src 'self' https:; connect-src 'self' https://cloudflareinsights.com; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests";
const virtualHosts = [...conf.matchAll(
    /<VirtualHost\s+([^>]+)>([\s\S]*?)<\/VirtualHost>/g
)].map((match) => ({ bind: match[1].trim(), body: match[2] }));

describe('preview Apache vhost', () => {
    it('has only the port 80 redirect and port 443 host', () => {
        expect(virtualHosts.map(({ bind }) => bind)).toEqual(['*:80', '*:443']);

        const redirect = virtualHosts[0].body;
        expect(redirect).toMatch(/^\s*ServerName explorer-beta\.xchain\.io$/m);
        expect(redirect).toMatch(/^\s*RewriteEngine On$/m);
        expect(redirect).toMatch(
            /^\s*RewriteRule \^\/\?\(\.\*\) https:\/\/explorer-beta\.xchain\.io\/\$1 \[R=301,L\]$/m
        );
    });

    it('serves the static preview with the required TLS and proxy settings', () => {
        const secure = virtualHosts[1].body;
        expect(secure).toMatch(/^\s*ServerName explorer-beta\.xchain\.io$/m);
        expect(secure).toMatch(/^\s*SSLEngine on$/m);
        expect(secure).toMatch(
            /^\s*SSLCertificateFile\s+\/etc\/ssl\/certs\/xchain-wildcard-fullchain\.pem$/m
        );
        expect(secure).toMatch(
            /^\s*SSLCertificateKeyFile\s+\/etc\/ssl\/private\/xchain-wildcard\.key$/m
        );
        for (const directive of [
            'DocumentRoot /var/www/explorer-beta/current',
            'FallbackResource /index.html',
            'ProxyPreserveHost On',
            'ProxyRequests Off',
            'RequestHeader set X-Forwarded-Proto "https"',
            'ErrorLog ${APACHE_LOG_DIR}/explorer-beta/error.log',
            'CustomLog ${APACHE_LOG_DIR}/explorer-beta/access.log combined_peer'
        ]) {
            expect(secure).toContain(directive);
        }

        const directory = secure.match(
            /<Directory \/var\/www\/explorer-beta\/current>([\s\S]*?)<\/Directory>/
        );
        expect(directory).not.toBeNull();
        expect(directory[1]).toMatch(/^\s*Options -Indexes$/m);
        expect(directory[1]).toMatch(/^\s*Require all granted$/m);
    });

    it('keeps the Cloudflare includes at their required scopes', () => {
        const secure = virtualHosts[1].body;
        const location = secure.match(/<Location "\/">([\s\S]*?)<\/Location>/);
        expect(location).not.toBeNull();
        expect(location[1]).toMatch(
            /^\s*Include conf-available\/cloudflare-origin-allow\.conf$/m
        );

        const outsideLocation = secure.replace(location[0], '');
        expect(outsideLocation).toMatch(
            /^\s*Include conf-available\/cloudflare-remoteip\.conf$/m
        );
        expect(outsideLocation).not.toContain('cloudflare-origin-allow.conf');
        expect(location[1]).not.toContain('cloudflare-remoteip.conf');
    });

    it('proxies only the API, icon and relay paths', () => {
        const secure = virtualHosts[1].body;
        const proxies = [...secure.matchAll(
            /^\s*ProxyPassMatch\s+(\S+)\s+(\S+)\s*$/gm
        )].map((match) => ({ pattern: new RegExp(match[1]), target: match[2] }));

        expect(proxies).toHaveLength(3);
        expect(proxies.map(({ target }) => target)).toEqual([
            'http://127.0.0.1:18080',
            'http://127.0.0.1:18080',
            'http://127.0.0.1:18080'
        ]);

        const patterns = proxies.map(({ pattern }) => pattern);
        for (const coin of [
            'BTC', 'LTC', 'DOGE', 'TBTC', 'TLTC', 'TDOGE', 'RBTC', 'RLTC', 'RDOGE'
        ]) {
            expect(patterns.some((pattern) => pattern.test(`/${coin}/api/network`))).toBe(true);
        }
        for (const path of ['/icon/TBTC/testnet/XCHAIN.png', '/relay']) {
            expect(patterns.some((pattern) => pattern.test(path))).toBe(true);
        }
        for (const path of [
            '/XBTC/api/network', '/TBTC/token/XCHAIN', '/TBTC/apix/', '/index.html'
        ]) {
            expect(patterns.some((pattern) => pattern.test(path))).toBe(false);
        }

        expect(secure).not.toMatch(/^\s*ProxyPass\s+\/(?:\s|$)/m);
        expect(secure).not.toMatch(/websocket|ws:\/\/|RewriteCond/i);
    });

    it('sets the exact preview response headers', () => {
        const secure = virtualHosts[1].body;
        const csp = secure.match(
            /^\s*Header always set Content-Security-Policy "([^"]+)"$/m
        );
        expect(csp).not.toBeNull();
        expect(csp[1]).toBe(policy);
        expect(csp[1]).toContain("form-action 'self'");
        expect(csp[1]).toContain('upgrade-insecure-requests');
        expect(secure).toMatch(/^\s*Header always set X-Robots-Tag "noindex"$/m);

        const files = secure.match(/<FilesMatch "([^"]+)">([\s\S]*?)<\/FilesMatch>/);
        expect(files).not.toBeNull();
        const filePattern = new RegExp(files[1]);
        expect(filePattern.test('index.html')).toBe(true);
        expect(filePattern.test('config.json')).toBe(true);
        expect(filePattern.test('index.htm')).toBe(false);
        expect(files[2]).toMatch(/^\s*Header set Cache-Control "no-cache"$/m);
    });
});
