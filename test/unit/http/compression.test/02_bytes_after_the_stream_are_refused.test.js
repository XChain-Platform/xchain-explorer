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
 ********************************************************************/

'use strict';

const assert = require('assert');
const crypto = require('crypto');
const zlib = require('zlib');
const compression = require('../../../../src/http/compression.js');
const multipartStream = require('../../../../src/explorer/multipart_stream.js');

const COMPRESSED = 'FILE|0|doc.txt|text/plain|Doc|memo|||||1';
const ORIGINAL = Buffer.from('explorer serve path payload. '.repeat(300), 'utf8');
const DEFLATED = zlib.deflateRawSync(ORIGINAL);
const TAILS = { 'one zero byte': Buffer.from([0]), JUNK: Buffer.from('JUNK'), 'a second stream': DEFLATED, '70000 bytes': Buffer.alloc(70000, 7) };
const REFUSED = { ok: false, error: 'INVALID_DEFLATE_STREAM' };

async function inspectParts(parts) {
    const record = {
        total_parts: parts.length,
        total_bytes: parts.reduce((sum, bytes) => sum + bytes.length, 0),
        parts: parts.map((bytes, position) => ({
            position, byte_length: bytes.length,
            part_digest: crypto.createHash('sha256').update(bytes).digest('hex')
        }))
    };
    const db = { readPartBytes: async (config, rec, positions) => positions.map(position => ({ position, raw_data: parts[position] })) };
    return await multipartStream.inspectInflated(db, {}, record);
}

describe('explorer FILE bytes after the end of the deflate stream', function () {
    for (const [name, tail] of Object.entries(TAILS)) {
        const stored = Buffer.concat([DEFLATED, tail]);

        it('serves stored form when followed by ' + name, async function () {
            const r = await compression.resolveServedBytes(stored, COMPRESSED);
            assert.strictEqual(r.storedForm, true);
            assert.strictEqual(r.error, 'INVALID_DEFLATE_STREAM');
            assert.ok(r.bytes.equals(stored));
            assert.deepStrictEqual(await compression.inspectStoredInflate(stored, 1e6), REFUSED);
        });

        it('refuses a multipart FILE followed by ' + name, async function () {
            assert.deepStrictEqual(await inspectParts([stored]), REFUSED);
            assert.deepStrictEqual(await inspectParts([DEFLATED, tail]), REFUSED);
            assert.deepStrictEqual(await inspectParts([DEFLATED.subarray(0, 9), DEFLATED.subarray(9), tail, tail]), REFUSED);
        });
    }

    it('still accepts clean streams, whole and in parts', async function () {
        const ok = { ok: true, length: ORIGINAL.length };
        assert.deepStrictEqual(await compression.inspectStoredInflate(DEFLATED, 1e6), ok);
        assert.deepStrictEqual(await inspectParts([DEFLATED]), ok);
        assert.deepStrictEqual(await inspectParts([DEFLATED.subarray(0, 9), DEFLATED.subarray(9)]), ok);
    });
});
