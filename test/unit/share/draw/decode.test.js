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
 * Link card pictures: decoding, shape, pixel art and the first frame.
 *
 ********************************************************************/

'use strict';

const assert = require('assert');
const { decodePicture, toJpeg } = require('../../../../src/share/draw/decode');
const { png, jpeg, webp, gif } = require('./support/pictures');

const box = { width: 560, height: 630 };
const red = () => [200, 20, 20, 255];
const at = (p, x, y) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const near = (found, wanted, by = 12) => found.forEach((v, i) => assert.ok(Math.abs(v - wanted[i]) <= by, `${found} is not ${wanted}`));

describe('share/draw/decode', () => {
    it('keeps the shape and fits the box, for wide, tall and extreme pictures', () => {
        for (const [w, h] of [[1000, 500], [300, 900], [2000, 2], [2, 2000], [560, 630], [1, 1]]) {
            const p = decodePicture(jpeg(w, h, red), box);
            assert.ok(p.width <= box.width && p.height <= box.height, `${w}x${h}`);
            assert.ok(p.width === box.width || p.height === box.height, `${w}x${h} fills one side`);
            assert.ok(Math.abs(p.height - Math.max(1, p.width * h / w)) <= 1 || Math.abs(p.width - Math.max(1, p.height * w / h)) <= 1);
            near(at(p, p.width >> 1, p.height >> 1), [200, 20, 20, 255]);
        }
    });

    it('shows the whole picture: all four corners are still there after shrinking', () => {
        const corner = (x, y) => (x < 100 ? (y < 100 ? [255, 0, 0, 255] : [0, 255, 0, 255]) : y < 100 ? [0, 0, 255, 255] : [255, 255, 0, 255]);
        const p = decodePicture(png(1400, 1400, (x, y) => corner(x < 700 ? 0 : 1000, y < 700 ? 0 : 1000)), box);
        near(at(p, 0, 0), [255, 0, 0, 255]);
        near(at(p, 0, p.height - 1), [0, 255, 0, 255]);
        near(at(p, p.width - 1, 0), [0, 0, 255, 255]);
        near(at(p, p.width - 1, p.height - 1), [255, 255, 0, 255]);
    });

    it('enlarges small pixel art by whole steps and without a new colour', () => {
        const p = decodePicture(png(24, 24, (x, y) => ((x + y) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255])), box);
        assert.deepStrictEqual([p.width, p.height], [552, 552]);
        const colours = new Set();
        for (let i = 0; i < p.data.length; i += 4) colours.add(p.data[i]);
        assert.deepStrictEqual([...colours].sort(), [0, 255]);
        assert.deepStrictEqual(at(p, 22, 0), [0, 0, 0, 255]);
        assert.deepStrictEqual(at(p, 23, 0), [255, 255, 255, 255]);
    });

    it('shrinks without dark edges where a picture is transparent', () => {
        const p = decodePicture(png(1200, 1200, (x) => (x < 601 ? [255, 255, 255, 255] : [0, 0, 0, 0])), box);
        for (let x = 0; x < p.width; x += 1) if (at(p, x, 100)[3] > 0) near(at(p, x, 100).slice(0, 3), [255, 255, 255]);
    });

    it('takes only the first frame of a moving GIF, also when the file is cut after it', () => {
        const moving = gif(200, 200, [0, 2, 1]);
        near(at(decodePicture(moving, box), 50, 50), [255, 0, 0, 255]);
        near(at(decodePicture(moving.subarray(0, Math.floor(moving.length * 0.6)), box), 50, 50), [255, 0, 0, 255]);
    });
});

describe('share/draw/decode', () => {
    it('reads WebP with and without transparency', () => {
        near(at(decodePicture(webp(40, 40, red), box), 10, 10), [200, 20, 20, 255]);
        near(at(decodePicture(webp(400, 400, (x) => (x < 200 ? [10, 200, 10, 255] : [0, 0, 0, 0])), box), 10, 10), [10, 200, 10, 255]);
    });

    it('turns a photo the way its camera noted', () => {
        const photo = jpeg(64, 32, (x) => (x < 32 ? [250, 0, 0, 255] : [0, 0, 250, 255]));
        const note = Buffer.from('ffe10022457869660000' + '4d4d002a00000008' + '0001' + '011200030000000100060000' + '00000000', 'hex');
        const p = decodePicture(Buffer.concat([photo.subarray(0, 2), note, photo.subarray(2)]), box);
        assert.ok(p.height > p.width);
        near(at(p, 100, 20), [250, 0, 0, 255], 20);
        near(at(p, 100, p.height - 20), [0, 0, 250, 255], 20);
    });

    it('refuses a cut file of each type instead of drawing half of it', () => {
        const noisy = (x, y) => [(x * 7 + y * 13) % 255, (x * y) % 255, (x * 3) % 255, 255];
        for (const whole of [png(90, 90, noisy), jpeg(90, 90, noisy), webp(90, 90, noisy), gif(90, 90, [2])]) {
            assert.ok(!decodePicture(whole, box).problem);
            for (const share of [0.3, 0.6, 0.9]) assert.ok(decodePicture(whole.subarray(0, Math.floor(whole.length * share)), box).problem, `${whole.length} ${share}`);
        }
    });

    it('answers with a reason for a broken, cut, empty or lying picture', () => {
        const whole = png(300, 300, (x, y) => [x % 255, y % 255, (x * y) % 255, 255]);
        const lying = Buffer.from(whole);
        lying.writeUInt32BE(5000, 16);
        lying.writeUInt32BE(5000, 20);
        for (const bytes of [whole.subarray(0, 400), lying, Buffer.concat([whole.subarray(0, 40), Buffer.alloc(500, 7)])]) {
            assert.strictEqual(typeof decodePicture(bytes, box).problem, 'string');
        }
        assert.strictEqual(decodePicture(png(50, 50, () => [0, 0, 0, 0]), box).problem, 'nothing-to-see');
    });

    it('keeps the finished JPEG under its limit even for noise', () => {
        let seed = 1;
        const noise = new Uint8Array(1200 * 630 * 4).map(() => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed >> 16; });
        const bytes = toJpeg(noise, 1200, 630, 290_000);
        assert.ok(bytes.length <= 290_000);
        assert.deepStrictEqual([bytes[0], bytes[1]], [0xff, 0xd8]);
    });
});
