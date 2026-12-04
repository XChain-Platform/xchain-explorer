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
import { describe, expect, it } from 'vitest';

const webRoot = path.resolve(import.meta.dirname, '../..');
const sourceRoot = path.join(webRoot, 'src');
const guideDir = path.join(sourceRoot, 'style-guide/sections');
const componentDirs = ['parts', 'lists', 'money', 'actions', 'shell'];
const excludedFiles = new Set(['Router.jsx', 'brandIcons.jsx', 'App.jsx', 'main.jsx']);
const componentExport = /^export\s+(?:function|const)\s+([A-Z][A-Za-z0-9]*)\b/gm;
const importDeclaration = /^import\s+([\s\S]*?)\s+from\s+['"][^'"]+['"];?/gm;

function sourceFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) return sourceFiles(file);
        if (!entry.isFile() || !/\.[cm]?[jt]sx?$/.test(entry.name)) return [];
        return excludedFiles.has(entry.name) ? [] : [file];
    });
}

function exportedComponents() {
    return componentDirs.flatMap((directory) => (
        sourceFiles(path.join(sourceRoot, directory)).flatMap((file) => {
            const source = fs.readFileSync(file, 'utf8');
            return [...source.matchAll(componentExport)].map((match) => match[1]);
        })
    ));
}

function sectionImports() {
    const imported = new Set();
    for (const file of sourceFiles(guideDir)) {
        const source = fs.readFileSync(file, 'utf8');
        for (const declaration of source.matchAll(importDeclaration)) {
            for (const name of declaration[1].matchAll(/\b[A-Za-z_$][\w$]*\b/g)) {
                imported.add(name[0]);
            }
        }
    }
    return imported;
}

describe('style guide component coverage', () => {
    it('imports every exported explorer component into a section', () => {
        const imported = sectionImports();
        const missing = [...new Set(exportedComponents())]
            .filter((name) => !imported.has(name))
            .sort();

        expect(missing, 'add every missing component to the appropriate style-guide section')
            .toEqual([]);
    });
});
