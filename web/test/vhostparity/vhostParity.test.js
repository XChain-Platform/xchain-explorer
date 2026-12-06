// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

import { vhostParity } from '../../tools/vhostParity.mjs';

const LIVE_CONF = `
<VirtualHost *:80>
    ServerName explorer.xchain.io
</VirtualHost>

<VirtualHost *:443>
    SSLCertificateFile /etc/ssl/explorer/fullchain.pem
    SSLCertificateKeyFile /etc/ssl/explorer/private.key
    Include /etc/apache2/cloudflare-remoteip.conf
    RequestHeader set X-Forwarded-Proto "https"
    <Location "/">
        Include /etc/apache2/cloudflare-origin-allow.conf
    </Location>
</VirtualHost>
`;

function changed(search, replacement) {
    return LIVE_CONF.replace(search, replacement);
}

describe('vhostParity', () => {
    test('accepts matching beta and live configurations', () => {
        expect(vhostParity(LIVE_CONF, LIVE_CONF)).toEqual({
            ok: true,
            mismatches: []
        });
    });

    test('matches directive names case-insensitively', () => {
        const betaConf = LIVE_CONF
            .replaceAll('VirtualHost', 'virtualhost')
            .replace('SSLCertificateFile', 'sslcertificatefile')
            .replace('SSLCertificateKeyFile', 'sslcertificatekeyfile')
            .replaceAll('Include', 'include')
            .replace('RequestHeader', 'requestheader')
            .replaceAll('Location', 'location');

        expect(vhostParity(betaConf, LIVE_CONF).ok).toBe(true);
    });

    test.each([
        [
            'cert',
            changed(
                '/etc/ssl/explorer/fullchain.pem',
                '/etc/ssl/beta/fullchain.pem'
            )
        ],
        [
            'remoteip',
            changed('    Include /etc/apache2/cloudflare-remoteip.conf\n', '')
                .replace(
                    '    <Location "/">\n',
                    '    <Location "/">\n'
                    + '        Include /etc/apache2/cloudflare-remoteip.conf\n'
                )
        ],
        [
            'originAllow',
            changed('        Include /etc/apache2/cloudflare-origin-allow.conf\n', '')
        ],
        [
            'forwardedProto',
            changed(
                '    RequestHeader set X-Forwarded-Proto "https"',
                '    # RequestHeader set X-Forwarded-Proto "https"'
            )
        ],
        [
            'bind443',
            changed('<VirtualHost *:443>', '<VirtualHost 10.0.0.1:443>')
        ]
    ])('reports a %s mismatch', (check, betaConf) => {
        const result = vhostParity(betaConf, LIVE_CONF);

        expect(result.ok).toBe(false);
        expect(result.mismatches.map((mismatch) => mismatch.check)).toContain(check);
    });

    test('does not expose either certificate key path', () => {
        const betaConf = changed(
            '/etc/ssl/explorer/private.key',
            '/etc/ssl/beta/private.key'
        );
        const result = vhostParity(betaConf, LIVE_CONF);
        const mismatch = result.mismatches.find(({ check }) => check === 'key');

        expect(mismatch).toBeDefined();
        expect(mismatch.detail).not.toContain('/etc/ssl/explorer/private.key');
        expect(mismatch.detail).not.toContain('/etc/ssl/beta/private.key');
    });

    test('reports only bind443 when a configuration has no 443 block', () => {
        expect(vhostParity('<VirtualHost *:80></VirtualHost>', LIVE_CONF).mismatches)
            .toEqual([expect.objectContaining({ check: 'bind443' })]);
    });

    test('returns simultaneous mismatches in the specified order', () => {
        const betaConf = LIVE_CONF
            .replace('<VirtualHost *:443>', '<VirtualHost 10.0.0.1:443>')
            .replace('/etc/ssl/explorer/fullchain.pem', '/different/cert.pem')
            .replace('/etc/ssl/explorer/private.key', '/different/key.pem')
            .replace('    Include /etc/apache2/cloudflare-remoteip.conf\n', '')
            .replace('        Include /etc/apache2/cloudflare-origin-allow.conf\n', '')
            .replace('    RequestHeader', '    # RequestHeader');

        expect(vhostParity(betaConf, LIVE_CONF).mismatches.map(({ check }) => check))
            .toEqual([
                'bind443',
                'cert',
                'key',
                'remoteip',
                'originAllow',
                'forwardedProto'
            ]);
    });
});

describe('vhostParity entry point', () => {
    const script = resolve('web/tools/vhostParity.mjs');

    test('prints success for a matching pair and mismatches with status 1', () => {
        const directory = mkdtempSync(join(tmpdir(), 'vhost-parity-'));
        const livePath = join(directory, 'live.conf');
        const betaPath = join(directory, 'beta.conf');
        writeFileSync(livePath, LIVE_CONF);
        writeFileSync(betaPath, LIVE_CONF);

        const matching = spawnSync(process.execPath, [script, betaPath, livePath], {
            encoding: 'utf8'
        });

        expect(matching.status).toBe(0);
        expect(matching.stdout.trim()).toBe('VHOST PARITY OK');

        writeFileSync(betaPath, changed(
            '/etc/ssl/explorer/fullchain.pem',
            '/etc/ssl/beta/fullchain.pem'
        ));
        const mismatching = spawnSync(process.execPath, [script, betaPath, livePath], {
            encoding: 'utf8'
        });

        expect(mismatching.status).toBe(1);
        expect(mismatching.stdout).toContain('VHOST PARITY MISMATCH cert:');
    });
});
