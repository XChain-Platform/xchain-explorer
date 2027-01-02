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
 * XChain Explorer - how a picture becomes an icon
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { png, gif, jpeg } = require('../share/draw/support/pictures.js');
const { IconDrawer } = require('../../../src/icons/draw.js');
const { readPng } = require('./support/world.js');

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const plainPng = (colour, width = 40, height = 40) => png(width, height, () => colour);

const refused = async (drawer, bytes, why) => {
    let error = null;
    try { await drawer.draw(bytes); } catch(found){ error = found; }
    expect(error, why).to.be.an('error');
    expect(error.message, why).to.match(/^picture refused: /);
};


describe('icon worker: pictures', function(){
    this.timeout(20000);
    const drawer = new IconDrawer();
    after(() => drawer.close());

    it('fits a wide, a tall and a small picture into the square, whole and undistorted', async () => {
        // Two halves of different colour show that nothing is cut off and nothing is stretched.
        const halves = (x, y, width, height) => width > height ? (x < width / 2 ? RED : BLUE) : (y < height / 2 ? RED : BLUE);
        for(const [width, height] of [[400, 200], [200, 400], [1000, 10], [300, 300], [32, 16], [700, 690]]){
            const { large, small } = await drawer.draw(png(width, height, (x, y) => halves(x, y, width, height)));
            for(const [bytes, side] of [[large, 256], [small, 64]]){
                const icon = readPng(bytes);
                expect([icon.width, icon.height]).to.deep.equal([side, side]);
                let [left, right, top, bottom] = [side, -1, side, -1];
                for(let y = 0; y < side; y++) for(let x = 0; x < side; x++) if(icon.at(x, y)[3] > 127){
                    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
                }
                const shape = [right - left + 1, bottom - top + 1];
                const name = `${width}x${height} at ${side}`;
                expect(Math.max(...shape), name).to.be.at.least(side - side / 32);
                expect(Math.abs(shape[0] - Math.max(...shape) * Math.min(1, width / height)), name).to.be.at.most(2);
                expect(Math.abs(shape[1] - Math.max(...shape) * Math.min(1, height / width)), name).to.be.at.most(2);
                expect(Math.abs(left - (side - 1 - right)), name + ' in the middle').to.be.at.most(1);
                expect(Math.abs(top - (side - 1 - bottom)), name + ' in the middle').to.be.at.most(1);
                if(Math.min(...shape) > 4){
                    expect(icon.at(left + 2, top + 2).slice(0, 3), name).to.deep.equal(RED.slice(0, 3));
                    expect(icon.at(right - 2, bottom - 2).slice(0, 3), name).to.deep.equal(BLUE.slice(0, 3));
                }
            }
        }
    });

    it('keeps the border transparent and the see-through parts of a picture', async () => {
        const { large } = await drawer.draw(png(200, 100, (x) => x < 100 ? RED : [0, 0, 0, 0]));
        const icon = readPng(large);
        expect(icon.at(128, 5)[3]).to.equal(0);
        expect(icon.at(60, 128)).to.deep.equal(RED);
        expect(icon.at(200, 128)[3]).to.equal(0);
    });

    it('draws the first picture of a moving GIF, and of a JPEG', async () => {
        expect(readPng((await drawer.draw(gif(30, 30, [0, 2, 1]))).large).at(128, 128)).to.deep.equal(RED);
        expect(readPng((await drawer.draw(jpeg(50, 50, () => BLUE))).large).at(128, 128)[2]).to.be.above(240);
    });

    it('gives the same bytes for the same picture, so its address stays', async () => {
        const one = await drawer.draw(plainPng(RED));
        const two = await drawer.draw(plainPng(RED));
        expect(one.large.equals(two.large) && one.small.equals(two.small)).to.equal(true);
    });
});

describe('icon worker: pictures it refuses', function(){
    this.timeout(20000);
    const drawer = new IconDrawer();
    after(() => drawer.close());

    it('refuses what is no whole, sane picture and goes on with the next one', async () => {
        const huge = Buffer.from(plainPng(RED));
        huge.writeUInt32BE(50000, 16); huge.writeUInt32BE(50000, 20);
        const lying = Buffer.from(plainPng(RED));
        lying.writeUInt32BE(41, 16);
        const list = { empty: Buffer.alloc(0), text: Buffer.from('hello, this is no picture'), svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><image href="http://169.254.169.254/"/></svg>'),
            html: Buffer.from('<!DOCTYPE html><script>alert(1)</script>'), huge, lying, cut: jpeg(200, 200, () => RED).subarray(0, 500),
            'only a start': Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), 'too many bytes': Buffer.concat([plainPng(RED), Buffer.alloc(5 * 1024 * 1024)]),
            'nothing to see': png(20, 20, () => [1, 2, 3, 0]), zip: Buffer.from('PK\x03\x04' + 'x'.repeat(100)) };
        for(const [why, bytes] of Object.entries(list)) await refused(drawer, bytes, why);
        expect(readPng((await drawer.draw(plainPng(GREEN))).large).at(128, 128)).to.deep.equal(GREEN);
    });

    it('ends a drawing that takes too long, and draws the next one', async () => {
        const stuck = new IconDrawer({ thread: require.resolve('./support/stuck_thread.js'), drawMs: 100 });
        const started = Date.now();
        const answers = await Promise.allSettled([stuck.draw(plainPng(RED)), stuck.draw(plainPng(BLUE))]);
        expect(answers.map(({ status }) => status)).to.deep.equal(['rejected', 'rejected']);
        expect(answers[0].reason.message).to.include('too long');
        expect(Date.now() - started).to.be.below(5000);
        await stuck.close();
    });
});
