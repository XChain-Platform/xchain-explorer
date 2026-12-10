// @vitest-environment node

// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const explorerRoot = fileURLToPath(new URL('../../../', import.meta.url));
const conf = readFileSync(
    resolve(explorerRoot, 'deploy/apache/explorer-beta.xchain.io.conf'),
    'utf8',
);

describe('beta static asset delivery', () => {
    it('caches hashed assets immutably while keeping entry configuration uncached', () => {
        expect(conf).toMatch(
            /<LocationMatch "\^\/assets\/">[\s\S]*?Header set Cache-Control "public, max-age=31536000, immutable"[\s\S]*?<\/LocationMatch>/,
        );
        const noCache = conf.match(
            /<FilesMatch "([^"]+)">([\s\S]*?)<\/FilesMatch>/,
        );
        expect(noCache).not.toBeNull();
        const noCachePattern = new RegExp(noCache[1]);
        for (const path of [
            'index.html',
            'config.json',
            'openapi.json',
            'build-info.json',
        ]) {
            expect(noCachePattern.test(path)).toBe(true);
        }
        expect(noCachePattern.test('themes/light.json')).toBe(false);
        const themes = conf.match(
            /<LocationMatch "(\^\/themes[^"]+)">([\s\S]*?)<\/LocationMatch>/,
        );
        expect(themes).not.toBeNull();
        const themesPattern = new RegExp(themes[1]);
        expect(themesPattern.test('/themes/light.json')).toBe(true);
        expect(themesPattern.test('/themes/nested/light.json')).toBe(false);
        expect(themes[2]).toContain('Header set Cache-Control "no-cache"');
        expect(noCache[2]).toContain('Header set Cache-Control "no-cache"');
        expect(conf).toContain('Header set Cache-Control "public, max-age=86400"');
    });

    it('serves precompressed assets and retains on-the-fly text compression', () => {
        expect(conf).toMatch(/RewriteCond %\{HTTP:Accept-Encoding\} .*br/);
        expect(conf).toMatch(/RewriteCond %\{HTTP:Accept-Encoding\} .*gzip/);
        expect(conf).toContain('RewriteCond %{DOCUMENT_ROOT}%{REQUEST_URI}.br -s');
        expect(conf).toContain('RewriteCond %{DOCUMENT_ROOT}%{REQUEST_URI}.gz -s');
        expect(conf).not.toContain('RewriteCond %{REQUEST_FILENAME}');
        expect(conf).toContain(
            'RewriteRule ^(.+\\.(css|html|js|json|svg))$ $1.br [QSA,L]',
        );
        expect(conf).toContain(
            'RewriteRule ^(.+\\.(css|html|js|json|svg))$ $1.gz [QSA,L]',
        );
        expect(conf).toContain('AddEncoding br .br');
        expect(conf).toContain('AddEncoding gzip .gz');
        expect(conf).toContain('Header merge Vary "Accept-Encoding"');

        const staticDirectory = conf.match(
            /<Directory \/var\/www\/explorer-beta\/current>([\s\S]*?)<\/Directory>/,
        );
        expect(staticDirectory).not.toBeNull();
        expect(staticDirectory[1]).toContain('AddOutputFilterByType BROTLI_COMPRESS');
        expect(staticDirectory[1]).toContain('AddOutputFilterByType DEFLATE');

        const outsideStaticDirectory = conf.replace(staticDirectory[0], '');
        expect(outsideStaticDirectory).not.toContain('AddOutputFilterByType BROTLI_COMPRESS');
        expect(outsideStaticDirectory).not.toContain('AddOutputFilterByType DEFLATE');
    });
});
