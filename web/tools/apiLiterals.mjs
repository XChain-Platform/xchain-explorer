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
import path from 'node:path';

export const API_LITERALS = Object.freeze(['/api/', '/icon/', '/relay']);

export function readSourceEntries(rootDir) {
    const entries = [];

    function walk(directory, relativeDirectory = '') {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
            const relativePath = relativeDirectory
                ? `${relativeDirectory}/${entry.name}`
                : entry.name;
            const absolutePath = path.join(directory, entry.name);

            if (entry.isDirectory()) {
                walk(absolutePath, relativePath);
            } else if (entry.isFile()) {
                entries.push({
                    path: relativePath,
                    text: fs.readFileSync(absolutePath, 'utf8'),
                });
            }
        }
    }

    walk(rootDir);
    entries.sort((left, right) => {
        if (left.path < right.path) return -1;
        if (left.path > right.path) return 1;
        return 0;
    });
    return entries;
}

export function findApiLiterals(entries, needles = API_LITERALS) {
    const matches = [];

    for (const entry of entries) {
        const lines = entry.text.split('\n');

        for (const [index, line] of lines.entries()) {
            for (const needle of needles) {
                if (line.includes(needle)) {
                    matches.push({
                        path: entry.path,
                        line: index + 1,
                        needle,
                    });
                }
            }
        }
    }

    return matches;
}
