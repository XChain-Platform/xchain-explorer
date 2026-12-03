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

import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { configs } from '../../../src/templates/static/others.js';

function sources(value) {
    if (Array.isArray(value)) {
        return value.flatMap(sources);
    }
    if (value === null || typeof value !== 'object') {
        return [];
    }

    return [
        ...(typeof value.src === 'string' ? [value.src] : []),
        ...Object.values(value).flatMap(sources),
    ];
}

const about = configs.find(({ path }) => path === 'about');
const publicRoot = resolve(process.cwd(), 'web/public');
const localSources = sources(about).filter((source) => source.startsWith('/'));

describe('about page images', () => {
    it.each(localSources)('serves %s from web/public', (source) => {
        const asset = resolve(publicRoot, `.${source}`);

        expect(asset.startsWith(`${publicRoot}/`)).toBe(true);
        expect(statSync(asset).isFile()).toBe(true);
    });

    it.each([
        'xchain-color-500.png',
        'logo-dankest-black-500.png',
    ])('copies %s byte for byte into the public images', (name) => {
        expect(readFileSync(resolve(publicRoot, 'images', name))).toEqual(
            readFileSync(resolve(process.cwd(), 'src/content/images', name))
        );
    });
});
