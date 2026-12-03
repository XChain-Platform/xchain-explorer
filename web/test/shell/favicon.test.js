// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const rootPath = process.cwd();

describe('favicons', () => {
    it('declares browser and touch icons in the document head', () => {
        const html = readFileSync(join(rootPath, 'web/index.html'), 'utf8');

        expect(html).toContain('<link rel="icon" href="/images/favicon.ico" sizes="any">');
        expect(html).toContain('<link rel="icon" type="image/png" href="/images/favicon.png">');
        expect(html).toContain('<link rel="apple-touch-icon" href="/images/favicon.png">');
    });

    it.each(['favicon.ico', 'favicon.png'])(
        'publishes %s byte-identically to the source asset',
        (fileName) => {
            const sourcePath = join(rootPath, 'src/content/images', fileName);
            const publicPath = join(rootPath, 'web/public/images', fileName);

            expect(existsSync(publicPath)).toBe(true);
            expect(readFileSync(publicPath)).toEqual(readFileSync(sourcePath));
        },
    );
});
