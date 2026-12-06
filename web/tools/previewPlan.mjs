// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const SHA_PATTERN = /^[0-9a-f]{40}$/;
const HOST_PATTERN = /^[A-Za-z0-9.-]+$/;
const ROOT_PATTERN = /^\/[A-Za-z0-9._/-]*$/;
const UNQUOTED_PATTERN = /^[A-Za-z0-9@%_+=:,./-]+$/;

function quote(value) {
    if (UNQUOTED_PATTERN.test(value)) return value;
    return `'${value.replaceAll("'", "'\\''")}'`;
}

function planLine(step) {
    return `${step.label}: ${[step.cmd, ...step.args].map(quote).join(' ')}`;
}

export function previewPlan({
    sha,
    host,
    root = '/var/www/explorer-beta',
    distDir = 'web/dist',
}) {
    if (!SHA_PATTERN.test(sha)) throw new RangeError('sha must be 40 lowercase hexadecimal characters');
    if (!HOST_PATTERN.test(host)) throw new RangeError('host must be a non-empty host name');
    if (!ROOT_PATTERN.test(root)) throw new RangeError('root must be an absolute path');

    const release = `${root}/releases/${sha}`;

    return [
        { label: 'check', cmd: 'ssh', args: [host, 'sudo', '-n', 'true'] },
        { label: 'build', cmd: 'node', args: ['web/tools/run.mjs', 'build'] },
        { label: 'fresh', cmd: 'ssh', args: [host, 'test', '!', '-e', release] },
        { label: 'mkdir', cmd: 'ssh', args: [host, 'sudo', '-n', 'mkdir', '-p', release] },
        {
            label: 'copy',
            cmd: 'rsync',
            args: [
                '-rlpt',
                '--rsync-path=sudo -n rsync',
                '--chown=www-data:www-data',
                '--chmod=D755,F644',
                '--',
                `${distDir}/`,
                `${host}:${release}/`,
            ],
        },
        {
            label: 'switch',
            cmd: 'ssh',
            args: [host, 'sudo', '-n', 'ln', '-sfn', release, `${root}/current`],
        },
    ];
}

export async function runPlan(plan, { exec, print, dryRun = false }) {
    const ran = [];

    for (const step of plan) {
        print(planLine(step));
        if (dryRun) continue;

        const code = await exec(step.cmd, step.args);
        if (code !== 0) return { ok: false, failed: step.label, code };
        ran.push(step.label);
    }

    return { ok: true, ran };
}
