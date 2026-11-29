/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

'use strict';

const assert = require('assert');
const zlib = require('zlib');
const compression = require('../../../../src/http/compression.js');

const bomb = zlib.deflateRawSync(Buffer.alloc(512 * 1024, 0));
const ordinary = zlib.deflateRawSync(Buffer.from('ordinary payload '.repeat(100)));

describe('explorer FILE decompression unusable maxRatio', function () {
    for (const [name, value] of [
        ['NaN', NaN],
        ['Infinity', Infinity],
        ['a non-numeric string', 'abc'],
        ['an object', {}]
    ]) {
        it(`keeps the streamed ratio guard on for ${name}`, async function () {
            const result = await compression.inflateStoredBytes(bomb, { maxRatio: value });
            assert.strictEqual(result.inflated, false);
            assert.strictEqual(result.storedForm, true);
            assert.strictEqual(result.error, 'RATIO_GUARD_TRIPPED');
            assert.ok(result.bytes.equals(bomb));
        });
    }

    it('preserves a zero ratio as a strict caller limit', async function () {
        const defaultResult = await compression.inflateStoredBytes(ordinary);
        assert.strictEqual(defaultResult.inflated, true);

        const result = await compression.inflateStoredBytes(ordinary, { maxRatio: 0 });
        assert.strictEqual(result.inflated, false);
        assert.strictEqual(result.error, 'RATIO_GUARD_TRIPPED');
    });
});
