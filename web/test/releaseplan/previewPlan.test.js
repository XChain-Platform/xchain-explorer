// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it, vi } from 'vitest';

import { previewPlan, runPlan } from '../../tools/previewPlan.mjs';

const SHA = '0123456789abcdef0123456789abcdef01234567';
const HOST = 'preview.example.test';
const ROOT = '/var/www/explorer-beta';
const RELEASE = `${ROOT}/releases/${SHA}`;

describe('previewPlan', () => {
    it('returns the six exact deployment steps in order', () => {
        expect(previewPlan({ sha: SHA, host: HOST })).toEqual([
            { label: 'check', cmd: 'ssh', args: [HOST, 'sudo', '-n', 'true'] },
            { label: 'build', cmd: 'node', args: ['web/tools/run.mjs', 'build'] },
            { label: 'fresh', cmd: 'ssh', args: [HOST, 'test', '!', '-e', RELEASE] },
            { label: 'mkdir', cmd: 'ssh', args: [HOST, 'sudo', '-n', 'mkdir', '-p', RELEASE] },
            {
                label: 'copy',
                cmd: 'rsync',
                args: [
                    '-rlpt',
                    '--rsync-path=sudo -n rsync',
                    '--chown=www-data:www-data',
                    '--chmod=D755,F644',
                    '--',
                    'web/dist/',
                    `${HOST}:${RELEASE}/`,
                ],
            },
            {
                label: 'switch',
                cmd: 'ssh',
                args: [HOST, 'sudo', '-n', 'ln', '-sfn', RELEASE, `${ROOT}/current`],
            },
        ]);
    });

    it('keeps the copy safety options and trailing path slashes', () => {
        const copy = previewPlan({ sha: SHA, host: HOST, distDir: 'output' })
            .find(({ label }) => label === 'copy');

        expect(copy.args).toContain('--rsync-path=sudo -n rsync');
        expect(copy.args).toContain('--chown=www-data:www-data');
        expect(copy.args).toContain('--chmod=D755,F644');
        expect(copy.args.at(-2)).toBe('output/');
        expect(copy.args.at(-1)).toBe(`${HOST}:${RELEASE}/`);
    });

    it('contains no delete or reload arguments', () => {
        const forbidden = new Set([
            'rm',
            'rmdir',
            'unlink',
            'apache2ctl',
            'systemctl',
            'service',
            'reload',
        ]);
        const args = previewPlan({ sha: SHA, host: HOST }).flatMap((step) => step.args);

        expect(args.some((arg) => forbidden.has(arg) || arg.startsWith('--delete'))).toBe(false);
    });

    it.each([
        ['a 7-character commit', { sha: '1234567', host: HOST }],
        ['an uppercase commit', { sha: SHA.toUpperCase(), host: HOST }],
        ['a host containing a space', { sha: SHA, host: 'preview host' }],
        ['a relative root', { sha: SHA, host: HOST, root: 'var/www/explorer-beta' }],
    ])('rejects %s', (_case, options) => {
        expect(() => previewPlan(options)).toThrow(RangeError);
    });
});

describe('runPlan', () => {
    it('prints all steps without executing a dry run', async () => {
        const plan = previewPlan({ sha: SHA, host: HOST });
        const exec = vi.fn();
        const print = vi.fn();

        await expect(runPlan(plan, { exec, print, dryRun: true })).resolves.toEqual({
            ok: true,
            ran: [],
        });
        expect(exec).not.toHaveBeenCalled();
        expect(print).toHaveBeenCalledTimes(6);
        expect(print.mock.calls.map(([line]) => line).find((line) => line.startsWith('copy:')))
            .toContain("'--rsync-path=sudo -n rsync'");
    });

    it('stops when the fresh check fails', async () => {
        const plan = previewPlan({ sha: SHA, host: HOST });
        const exec = vi.fn()
            .mockResolvedValueOnce(0)
            .mockResolvedValueOnce(0)
            .mockResolvedValueOnce(1);
        const print = vi.fn();

        await expect(runPlan(plan, { exec, print })).resolves.toEqual({
            ok: false,
            failed: 'fresh',
            code: 1,
        });
        expect(exec).toHaveBeenCalledTimes(3);
        expect(exec.mock.calls.some(([cmd]) => cmd === 'rsync')).toBe(false);
        expect(print).toHaveBeenCalledTimes(3);
    });

    it('executes all six steps in order', async () => {
        const plan = previewPlan({ sha: SHA, host: HOST });
        const exec = vi.fn().mockResolvedValue(0);
        const print = vi.fn();

        await expect(runPlan(plan, { exec, print })).resolves.toEqual({
            ok: true,
            ran: ['check', 'build', 'fresh', 'mkdir', 'copy', 'switch'],
        });
        expect(exec.mock.calls).toEqual(plan.map(({ cmd, args }) => [cmd, args]));
        expect(print).toHaveBeenCalledTimes(6);
    });
});
