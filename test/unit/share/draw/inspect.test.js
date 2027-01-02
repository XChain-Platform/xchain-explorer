/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - link card pictures: checking a stranger's picture
 *
 * Link card pictures: what is checked before a stranger's picture is decoded.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const { inspectPicture, MAX_BYTES } = require('../../../../src/share/draw/inspect');
const { png, jpeg, webp, gif } = require('./support/pictures');

const red = () => [200, 20, 20, 255];

describe('share/draw/inspect', () => {
    it('reads type and size of the four allowed types', () => {
        for (const [bytes, type] of [[png(7, 5, red), 'image/png'], [jpeg(7, 5, red), 'image/jpeg'], [webp(7, 5, red), 'image/webp'], [gif(7, 5, [0]), 'image/gif']]) {
            const found = inspectPicture(bytes);
            assert.strictEqual(found.type, type);
            assert.deepStrictEqual([found.width, found.height], [7, 5]);
        }
    });

    it('refuses drawings, pages and anything else by its first bytes', () => {
        for (const text of ['<svg xmlns="http://www.w3.org/2000/svg"/>', '<?xml version="1.0"?><svg/>', '<!doctype html><html></html>', 'BM123456789012345', 'II*\0aaaaaaaaaaaaaaaa', '%PDF-1.7 aaaaaaaaaaa', 'x']) {
            assert.strictEqual(inspectPicture(Buffer.from(text)).problem, 'unknown-type', text);
        }
    });

    it('takes nothing, text and other values as no picture', () => {
        for (const value of [null, undefined, '', 'text', 5, {}, [], Buffer.alloc(0)]) assert.strictEqual(inspectPicture(value).problem, 'none');
    });

    it('refuses more than 5 MB, whatever it is', () => {
        assert.strictEqual(inspectPicture(Buffer.concat([png(2, 2, red), Buffer.alloc(MAX_BYTES)])).problem, 'too-many-bytes');
    });

    it('refuses more than 30 million pixels from the header alone', () => {
        const big = png(2, 2, red);
        big.writeUInt32BE(6001, 16);
        big.writeUInt32BE(5000, 20);
        assert.strictEqual(inspectPicture(big).problem, 'too-many-pixels');
        big.writeUInt32BE(0xffffffff, 16);
        big.writeUInt32BE(1, 20);
        assert.strictEqual(inspectPicture(big).problem, 'too-many-pixels');
    });

    it('counts the larger size when a GIF frame is larger than its screen', () => {
        const bytes = gif(4, 4, [0]);
        bytes.writeUInt16LE(60000, 13 + 12 + 8 + 5);
        assert.strictEqual(inspectPicture(bytes).problem, 'too-many-pixels');
    });
});

describe('share/draw/inspect', () => {
    it('counts the larger size when a WebP canvas hides a larger picture', () => {
        const inner = webp(4, 4, red).subarray(12);
        const canvas = Buffer.alloc(18);
        canvas.write('VP8X', 0, 'latin1');
        canvas.writeUInt32LE(10, 4);
        canvas.writeUIntLE(0xffffff, 12, 3);
        canvas.writeUIntLE(0xffffff, 15, 3);
        const bytes = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBP', 'latin1'), canvas, inner]);
        assert.strictEqual(inspectPicture(bytes).problem, 'too-many-pixels');
    });

    it('counts the larger size when a JPEG carries two frame headers', () => {
        const bytes = jpeg(8, 8, red);
        const second = Buffer.from([0xff, 0xc0, 0, 11, 8, 0xff, 0xff, 0xff, 0xff, 1, 1, 0x11, 0]);
        assert.strictEqual(inspectPicture(Buffer.concat([bytes.subarray(0, 2), second, bytes.subarray(2)])).problem, 'too-many-pixels');
    });

    it('tells a cut file from a whole one; of a moving GIF only the first frame has to be there', () => {
        const noisy = (x, y) => [(x * 7 + y * 13) % 255, (x * y) % 255, (x * 3) % 255, 255];
        for (const whole of [jpeg(60, 60, noisy), webp(60, 60, noisy), gif(60, 60, [1])]) {
            assert.strictEqual(inspectPicture(whole).problem, undefined);
            assert.strictEqual(inspectPicture(whole.subarray(0, Math.floor(whole.length * 0.9))).problem, 'cut-file');
        }
        const moving = gif(60, 60, [1, 2, 0]);
        assert.strictEqual(inspectPicture(moving.subarray(0, Math.floor(moving.length / 2))).problem, undefined);
        assert.strictEqual(inspectPicture(moving.subarray(0, Math.floor(moving.length / 5))).problem, 'cut-file');
    });

    it('never throws on a cut or damaged file', () => {
        for (const whole of [png(9, 9, red), jpeg(9, 9, red), webp(9, 9, red), gif(9, 9, [0, 1])]) {
            for (let n = 1; n < whole.length; n += 1) inspectPicture(whole.subarray(0, n));
            for (let n = 0; n < Math.min(whole.length, 200); n += 1) {
                const broken = Buffer.from(whole);
                broken[n] = 0xff;
                inspectPicture(broken);
            }
        }
    });
});
