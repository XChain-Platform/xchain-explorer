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
 * XChain Explorer - what the icon worker fetches, keeps and takes away
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { png } = require('../share/draw/support/pictures.js');
const { HOUR, standInChain, iconWorld, filesBelow } = require('./support/world.js');

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const plainPng = (colour, width = 40, height = 40) => png(width, height, () => colour);


describe('icon worker: from a token to its icon', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    it('makes an icon from every kind of source', async () => {
        const red = plainPng(RED);
        Object.assign(at.world.files, { '/info.json': { name: 'A', images: [{ type: 'icon', data: at.world.url('/red.png') }] }, '/red.png': red });
        const onChain = JSON.stringify({ name: 'C', images: [{ type: 'icon', data_ref: 'action:8' }] });
        const chain = standInChain(new Map([
            ['DIRECT', at.world.url('/red.png')], ['STAMP', 'stamp:' + red.toString('base64')], ['FILE', 'action:7'], ['ONCHAIN', 'action:DOGE:9'], ['WORDS', 'only words'], ['NONE', null]
        ]), { files: { 'BTC:7': red, 'DOGE:9': onChain && Buffer.from(onChain), 'BTC:8': red } });
        const setup = await start(chain);
        const result = await setup.worker.round();
        expect(result).to.include({ due: 4, looked: 4, failed: 0, left: 0, icons: 4 });
        expect([...marks(setup).keys()]).to.deep.equal(['DIRECT', 'FILE', 'ONCHAIN', 'STAMP']);
        for(const tick of marks(setup).keys()) expect(iconOf(setup, tick).at(128, 128), tick).to.deep.equal(RED);
    });

    it('takes the icon the info file names, and the large picture only without one', async () => {
        Object.assign(at.world.files, { '/red.png': plainPng(RED), '/green.png': plainPng(GREEN) });
        const large = { type: 'large', data: at.world.url('/green.png') };
        const chain = standInChain(new Map([['BOTH', 'action:1'], ['LARGE', 'action:2'], ['BROKEN', 'action:3']]), { files: {
            'BTC:1': Buffer.from(JSON.stringify({ images: [large, { type: 'icon', size: '48x48', data: at.world.url('/red.png') }] })),
            'BTC:2': Buffer.from(JSON.stringify({ images: [large] })),
            'BTC:3': Buffer.from(JSON.stringify({ images: [large, { type: 'icon', data: at.world.url('/gone.png') }] })) } });
        const setup = await start(chain);
        await setup.worker.round();
        expect(iconOf(setup, 'BOTH').at(128, 128)).to.deep.equal(RED);
        expect(iconOf(setup, 'LARGE').at(128, 128)).to.deep.equal(GREEN);
        expect(iconOf(setup, 'BROKEN').at(128, 128)).to.deep.equal(GREEN);
        expect(setup.token('BROKEN').passed).to.equal('HTTP 404');
    });

    it('fetches a changed description and a new token in the next round, before everything else', async () => {
        Object.assign(at.world.files, { '/a.png': plainPng(RED), '/b.png': plainPng(BLUE) });
        const tokens = new Map([['OLD', at.world.url('/a.png')]]);
        const setup = await start(standInChain(tokens), { limits: { lanes: 1 } });
        await setup.worker.round();
        at.world.asked.length = 0;
        tokens.set('OLD2', at.world.url('/a.png?2'));
        at.world.files['/a.png?2'] = plainPng(GREEN);
        await setup.later(5 * 60 * 1000);
        expect(at.world.asked).to.deep.equal(['/a.png?2']);
        at.world.asked.length = 0;
        tokens.set('OLD2', at.world.url('/b.png'));
        await setup.later(HOUR);
        expect(at.world.asked).to.deep.equal(['/b.png', '/a.png']);
        expect(iconOf(setup, 'OLD2').at(128, 128)).to.deep.equal(BLUE);
    });
});

describe('icon worker: while something is broken', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    it('keeps the last good icon while the link, the host or the file is broken', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const tokens = new Map([['A', at.world.url('/a.png')]]);
        const setup = await start(standInChain(tokens));
        await setup.worker.round();
        const first = marks(setup).get('A');
        const broken = [404, 500, 'no picture at all', Buffer.alloc(0), plainPng(BLUE).subarray(0, 60), '<svg xmlns="http://www.w3.org/2000/svg"/>',
            (req, res) => res.destroy(), '{"message":"rate limit"}'];
        for(const answer of broken){
            at.world.files['/a.png'] = answer;
            const { silent, failed } = await setup.later(24 * HOUR);
            expect(silent + failed, String(answer)).to.be.at.least(1);
            expect(marks(setup).get('A')).to.equal(first);
            expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(RED);
        }
        at.world.files['/a.png'] = plainPng(BLUE);
        await setup.later(24 * HOUR);
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(BLUE);
        const second = marks(setup).get('A');
        tokens.set('A', at.world.url('/never.png'));
        await setup.later(HOUR);
        expect(marks(setup).get('A')).to.equal(second);
    });

    it('does not change to the large picture when the icon it was made from is gone for a while', async () => {
        const info = (name) => ({ name, images: [{ type: 'large', data: at.world.url('/large.png') }, { type: 'icon', data: at.world.url('/icon.png') }] });
        Object.assign(at.world.files, { '/icon.png': plainPng(RED), '/large.png': plainPng(GREEN), '/info.png': info('one') });
        const setup = await start(standInChain(new Map([['A', at.world.url('/info.png')]])));
        await setup.worker.round();
        at.world.files['/icon.png'] = 503;
        expect(await setup.later(HOUR)).to.include({ silent: 1, looked: 0 });
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(RED);
        at.world.files['/info.png'] = info('two');
        expect(await setup.later(HOUR)).to.include({ looked: 1, failed: 1 });
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(RED);
        expect(setup.token('A').error).to.equal('HTTP 503');
    });

    it('tries a failed fetch again after one hour, then six, then once a day', async () => {
        const setup = await start(standInChain(new Map([['A', at.world.url('/gone.png')]])));
        await setup.worker.round();
        const waits = [];
        for(let n = 0; n < 4; n++){
            const token = setup.token('A');
            waits.push((token.next - token.at) / HOUR);
            expect((await setup.later(token.next - setup.clock.now - 1)).looked).to.equal(0);
            expect((await setup.later(1)).looked).to.equal(1);
        }
        expect(waits).to.deep.equal([1, 6, 24, 24]);
    });
});

describe('icon worker: what goes and what stays', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    it('takes the icon away when the owner did, in the description or in the info file', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const info = (images) => Buffer.from(JSON.stringify({ name: 'X', images }));
        const tokens = new Map([['DESC', at.world.url('/a.png')], ['INFO', 'action:1'], ['STAYS', at.world.url('/a.png')]]);
        const chain = standInChain(tokens, { files: { 'BTC:1': info([{ type: 'icon', data: at.world.url('/a.png') }]) } });
        const setup = await start(chain);
        await setup.worker.round();
        expect(filesBelow(path.join(setup.dir, 'BTC'))).to.have.length(7);
        tokens.set('DESC', 'just words now');
        chain.files['BTC:1'] = info([]);
        await setup.later(24 * HOUR);
        expect([...marks(setup).keys()]).to.deep.equal(['STAYS']);
        expect(filesBelow(path.join(setup.dir, 'BTC'))).to.have.length(3);
    });

    it('keeps every icon when the database has no answer, half an answer or no tokens', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const tokens = new Map([['A', at.world.url('/a.png')]]);
        const chain = standInChain(tokens);
        const setup = await start(chain);
        await setup.worker.round();
        const first = marks(setup).get('A');
        const walk = chain.tokens;
        chain.tokens = async function*(){ yield { seen: 1000, tokens: [] }; throw new Error('connection lost'); };
        await setup.later(HOUR);
        expect(marks(setup).get('A')).to.equal(first);
        chain.tokens = walk;
        tokens.clear();
        await setup.later(HOUR);
        expect(marks(setup).get('A')).to.equal(first);
    });

    it('gives a token on the list the default logo, and its icon back when it is taken off', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const plain = ['BTC/A'];
        const setup = await start(standInChain(new Map([['A', at.world.url('/a.png')], ['B', at.world.url('/a.png')]])), { plain });
        await setup.worker.round();
        expect(marks(setup).get('A')).to.equal('');
        expect(at.world.asked).to.have.length(1);
        plain.length = 0;
        await setup.later(5 * 60 * 1000);
        expect(marks(setup).get('A')).to.equal(marks(setup).get('B'));
        plain.push('A');
        await setup.later(5 * 60 * 1000);
        expect(marks(setup).get('A')).to.equal('');
        expect(filesBelow(path.join(setup.dir, 'BTC'))).to.have.length(3);
    });
});

describe('icon worker: a long life', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    it('goes on after a restart, and without its notes from the index', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const chain = standInChain(new Map([['A', at.world.url('/a.png')]]));
        const first = await start(chain);
        await first.worker.round();
        const again = await start(chain, { dir: first.dir });
        expect((await again.worker.round()).looked).to.equal(0);
        fs.writeFileSync(path.join(first.dir, '.state/BTC-mainnet.json'), '{broken');
        fs.writeFileSync(path.join(first.dir, '.state/1-1.part'), 'half');
        at.world.files['/a.png'] = 404;
        const third = await start(chain, { dir: first.dir });
        expect(await third.worker.round()).to.include({ looked: 1, failed: 1, icons: 1 });
        expect(iconOf(third, 'A').at(128, 128)).to.deep.equal(RED);
        expect(fs.existsSync(path.join(first.dir, '.state/1-1.part'))).to.equal(false);
    });

    it('asks one server for two things at a time, and a slow one does not hold up the others', async () => {
        let open = 0;
        let most = 0;
        const slow = (req, res) => { most = Math.max(most, ++open); setTimeout(() => { open--; res.end(plainPng(RED)); }, 150); };
        const tokens = new Map();
        for(let n = 0; n < 6; n++){ tokens.set('S' + n, at.world.url('/slow' + n + '.png')); at.world.files['/slow' + n + '.png'] = slow; }
        const chain = standInChain(tokens, { files: { 'BTC:1': plainPng(BLUE) } });
        tokens.set('FAST', 'action:1');
        const order = [];
        const setup = await start(chain);
        const look = setup.worker.look.bind(setup.worker);
        setup.worker.look = async (job) => { const token = await look(job); order.push(job.tick); return token; };
        expect(await setup.worker.round()).to.include({ looked: 7, failed: 0 });
        expect(most).to.equal(2);
        expect(order[0]).to.equal('FAST');
    });

    it('reads 50,000 tokens without a picture and fetches, writes and remembers nothing of them', async () => {
        const tokens = new Map(Array.from({ length: 50000 }, (_, n) => ['T' + n, n % 3 ? null : 'words ' + n]));
        at.world.files['/a.png'] = plainPng(RED);
        tokens.set('ONE', at.world.url('/a.png'));
        const setup = await start(standInChain(tokens));
        expect(await setup.worker.round()).to.include({ due: 1, looked: 1, icons: 1 });
        expect(at.world.asked).to.deep.equal(['/a.png']);
        expect(filesBelow(setup.dir).filter(name => !name.startsWith('.state'))).to.have.length(3);
        expect(fs.statSync(path.join(setup.dir, '.state/BTC-mainnet.json')).size).to.be.below(1000);
    });
});
