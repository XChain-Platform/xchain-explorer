// @vitest-environment node
// Copyright (c) 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';

import {
    FINDING_KINDS,
    compareAllowlist,
    findStyleFindings,
    runStyleLint,
} from '../../tools/style-lint.mjs';

describe('style lint', () => {
    it('keeps the current source tree at its reviewed baseline', () => {
        const report = runStyleLint();

        expect(report.unexpected).toEqual([]);
        expect(report.findings).toHaveLength(report.allowlist.findings.length);
        for (const finding of report.allowlist.findings) {
            expect(finding.ruling).toBe('pre-existing, owed');
        }
    });

    it('reports every protected style-guide rule', () => {
        const findings = findStyleFindings([
            {
                path: 'web/src/example/example.module.css',
                text: [
                    '.cardShell { border-radius: 0; color: #fff; }',
                    '.page { padding: 0 var(--xc-space-2); background: rgb(1 2 3); }',
                    '.tabs { border-radius: 0; }',
                ].join('\n'),
            },
            {
                path: 'web/src/example/Raw.jsx',
                text: [
                    "const example = '<table is not JSX';",
                    'export function Raw() { return <table><tbody /></table>; }',
                ].join('\n'),
            },
            {
                path: 'web/src/parts/DataTable.jsx',
                text: 'export function DataTable() { return <table />; }',
            },
            {
                path: 'web/src/shell/dataMenu.js',
                text: "export const DATA_MENU = { history: { label: 'History', path: 'history' } };",
            },
            {
                path: 'web/src/example/page.jsx',
                text: [
                    "const TABS = [{ key: 'details', label: 'Details' }];",
                    "const config = { tabs: [{ id: 'summary', label: 'Summary' }] };",
                ].join('\n'),
            },
        ]);

        expect(new Set(findings.map(({ kind }) => kind))).toEqual(new Set(FINDING_KINDS));
        expect(findings.filter(({ kind }) => kind === 'square-corners')).toHaveLength(1);
        expect(findings.filter(({ kind }) => kind === 'off-token-colors')).toHaveLength(2);
        expect(findings.filter(({ kind }) => kind === 'page-padding')).toHaveLength(1);
        expect(findings.filter(({ kind }) => kind === 'raw-tables')).toHaveLength(1);
        expect(findings.filter(({ kind }) => kind === 'missing-icons')).toHaveLength(3);
    });

    it('checks color literals only in CSS modules where an XChain token exists', () => {
        const findings = findStyleFindings([
            {
                path: 'web/src/example/tokenized.module.css',
                text: '.item { color: #fff; background: var(--xc-surface); }',
            },
            {
                path: 'web/src/example/legacy.module.css',
                text: '.item { color: #000; }',
            },
        ]).filter(({ kind }) => kind === 'off-token-colors');

        expect(findings).toEqual([{
            kind: 'off-token-colors',
            path: 'web/src/example/tokenized.module.css',
            line: 1,
            property: 'color',
            value: '#fff',
        }]);
    });

    it('requires one reviewed allowance for each matching finding', () => {
        const finding = {
            kind: 'raw-tables',
            path: 'web/src/example/Raw.jsx',
            line: 10,
        };
        const allowed = {
            kind: 'raw-tables',
            path: 'web/src/example/Raw.jsx',
            ruling: 'pre-existing, owed',
        };

        expect(compareAllowlist([finding], { findings: [allowed] })).toEqual([]);
        expect(compareAllowlist([finding, { ...finding, line: 20 }], { findings: [allowed] }))
            .toEqual([{ ...finding, line: 20 }]);
    });
});
