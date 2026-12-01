// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
    API_LITERALS,
    findApiLiterals,
    readSourceEntries,
} from '../../tools/apiLiterals.mjs';

const temporaryDirectories = [];

function temporaryDirectory() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-api-literals-'));
    temporaryDirectories.push(directory);
    return directory;
}

afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

describe('findApiLiterals', () => {
    it('finds each API literal with its path and line', () => {
        const entries = [
            {
                path: 'api.js',
                text: "const before = true;\nconst u = '/TBTC/api/network';",
            },
            {
                path: 'icon.jsx',
                text: '<img src="/icon/BTC/testnet/X.png" />',
            },
            {
                path: 'relay.js',
                text: "fetch('/relay?url=x')",
            },
        ];

        expect(findApiLiterals(entries)).toEqual([
            { path: 'api.js', line: 2, needle: '/api/' },
            { path: 'icon.jsx', line: 1, needle: '/icon/' },
            { path: 'relay.js', line: 1, needle: '/relay' },
        ]);
    });

    it('reports multiple matches on one line in needles order', () => {
        const entries = [{
            path: 'combined.js',
            text: "fetch('/api/data').then(() => fetch('/relay?url=x'))",
        }];

        expect(findApiLiterals(entries)).toEqual([
            { path: 'combined.js', line: 1, needle: '/api/' },
            { path: 'combined.js', line: 1, needle: '/relay' },
        ]);
    });

    it('returns no matches for text without API literals', () => {
        expect(findApiLiterals([
            { path: 'clean.js', text: "const value = 'clean';" },
        ])).toEqual([]);
    });

    it('uses a custom needle list', () => {
        const entries = [{
            path: 'blocks.js',
            text: "const api = '/api/data';\nconst blocks = '/blocks';",
        }];

        expect(findApiLiterals(entries, ['/blocks'])).toEqual([
            { path: 'blocks.js', line: 2, needle: '/blocks' },
        ]);
    });

    it('exports a frozen default needle list', () => {
        expect(API_LITERALS).toEqual(['/api/', '/icon/', '/relay']);
        expect(Object.isFrozen(API_LITERALS)).toBe(true);
    });
});

describe('readSourceEntries', () => {
    it('reads regular files recursively in sorted path order', () => {
        const directory = temporaryDirectory();
        fs.mkdirSync(path.join(directory, 'sub', 'deeper'), { recursive: true });
        fs.writeFileSync(path.join(directory, 'a.js'), 'a text');
        fs.writeFileSync(path.join(directory, 'sub', 'b.jsx'), 'b text');
        fs.writeFileSync(path.join(directory, 'sub', 'deeper', 'c.json'), 'c text');

        expect(readSourceEntries(directory)).toEqual([
            { path: 'a.js', text: 'a text' },
            { path: 'sub/b.jsx', text: 'b text' },
            { path: 'sub/deeper/c.json', text: 'c text' },
        ]);
    });

    it('throws when the root directory does not exist', () => {
        const directory = temporaryDirectory();
        const missingDirectory = path.join(directory, 'missing');

        expect(() => readSourceEntries(missingDirectory)).toThrow();
    });
});
