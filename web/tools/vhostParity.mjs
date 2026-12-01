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
import { pathToFileURL } from 'node:url';

function unquote(value) {
    const match = value.match(/^(?:"([^"]*)"|'([^']*)'|(\S+))/);
    return match?.[1] ?? match?.[2] ?? match?.[3];
}

function vhost443(text) {
    const lines = text.split(/\r?\n/);
    let block = null;

    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index].trim();
        if (line.startsWith('#')) {
            continue;
        }

        const opening = line.match(/^<VirtualHost\s+([^>]+)>/i);
        if (!opening) {
            continue;
        }

        const bindings = opening[1].trim().split(/\s+/);
        if (!bindings.some((binding) => /:443$/i.test(binding))) {
            continue;
        }

        block = { bindings, lines: [] };
        for (index += 1; index < lines.length; index += 1) {
            const blockLine = lines[index].trim();
            if (/^<\/VirtualHost\s*>/i.test(blockLine)) {
                return block;
            }
            block.lines.push(blockLine);
        }
        return block;
    }

    return null;
}

function inspect(block) {
    const details = {
        bind443: block.bindings.length === 1 && block.bindings[0] === '*:443',
        cert: undefined,
        key: undefined,
        remoteip: false,
        originAllow: false,
        forwardedProto: false
    };
    const locations = [];

    for (const line of block.lines) {
        if (!line || line.startsWith('#')) {
            continue;
        }

        const location = line.match(/^<Location\s+(.+?)\s*>/i);
        if (location) {
            locations.push(unquote(location[1]));
            continue;
        }
        if (/^<\/Location\s*>/i.test(line)) {
            locations.pop();
            continue;
        }

        const directive = line.match(/^(\S+)(?:\s+(.*))?$/);
        const name = directive?.[1].toLowerCase();
        const value = directive?.[2]?.trim() ?? '';

        if (name === 'sslcertificatefile') {
            details.cert = unquote(value);
        } else if (name === 'sslcertificatekeyfile') {
            details.key = unquote(value);
        } else if (name === 'include') {
            const path = unquote(value) ?? '';
            if (locations.length === 0 && path.endsWith('cloudflare-remoteip.conf')) {
                details.remoteip = true;
            }
            if (locations.at(-1) === '/' && path.endsWith('cloudflare-origin-allow.conf')) {
                details.originAllow = true;
            }
        } else if (
            name === 'requestheader'
            && /^set\s+X-Forwarded-Proto\s+"https"\s*$/i.test(value)
        ) {
            details.forwardedProto = true;
        }
    }

    return details;
}

export function vhostParity(betaText, liveText) {
    const betaBlock = vhost443(betaText);
    const liveBlock = vhost443(liveText);

    if (!betaBlock || !liveBlock) {
        return {
            ok: false,
            mismatches: [{
                check: 'bind443',
                detail: 'both configurations must contain a 443 virtual host'
            }]
        };
    }

    const beta = inspect(betaBlock);
    const live = inspect(liveBlock);
    const mismatches = [];

    if (!beta.bind443 || !live.bind443) {
        mismatches.push({
            check: 'bind443',
            detail: 'both 443 virtual hosts must bind to *:443'
        });
    }
    if (beta.cert !== live.cert) {
        mismatches.push({
            check: 'cert',
            detail: `certificate paths differ: ${beta.cert ?? '(missing)'} vs ${live.cert ?? '(missing)'}`
        });
    }
    if (beta.key !== live.key) {
        mismatches.push({
            check: 'key',
            detail: 'certificate key paths differ'
        });
    }
    if (!beta.remoteip || !live.remoteip) {
        mismatches.push({
            check: 'remoteip',
            detail: 'both virtual hosts need the Cloudflare remote-IP include outside Location blocks'
        });
    }
    if (!beta.originAllow || !live.originAllow) {
        mismatches.push({
            check: 'originAllow',
            detail: 'both root Location blocks need the Cloudflare origin-allow include'
        });
    }
    if (!beta.forwardedProto || !live.forwardedProto) {
        mismatches.push({
            check: 'forwardedProto',
            detail: 'both virtual hosts need X-Forwarded-Proto set to https'
        });
    }

    return { ok: mismatches.length === 0, mismatches };
}

function main() {
    const [betaPath, livePath] = process.argv.slice(2);
    if (!betaPath || !livePath) {
        console.error('Usage: node web/tools/vhostParity.mjs <beta conf> <live conf|->');
        process.exitCode = 2;
        return;
    }

    const betaText = readFileSync(betaPath, 'utf8');
    const liveText = livePath === '-' ? readFileSync(0, 'utf8') : readFileSync(livePath, 'utf8');
    const result = vhostParity(betaText, liveText);

    if (result.ok) {
        console.log('VHOST PARITY OK');
        return;
    }

    for (const mismatch of result.mismatches) {
        console.log(`VHOST PARITY MISMATCH ${mismatch.check}: ${mismatch.detail}`);
    }
    process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main();
}
