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
 *
 **********************************************************************
 *
 * XChain Explorer - tests for the byte limits of everything the previews remember
 *
 * Each test fills one memory with large entries and stops at the first breach.
 * While coverage counters run, the filling and its answers stay, the weighing does not.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const v8 = require('v8');
const vm = require('vm');
const dns = require('dns');
const { expect } = require('chai');
const { SharePreviews } = require('../../../src/share/service.js');
const { Outside, OUTSIDE_NAME } = require('../../../src/share/outside.js');
const { FileStore } = require('../../../src/share/store.js');
const { MinuteCount } = require('../../../src/share/gate.js');
const { PlainTokens } = require('../../../src/share/plain_tokens.js');
const { font, FILES } = require('../../../src/share/draw/fonts.js');
const { countersOn, itMeasures, itAlsoMeasures } = require('../../helpers/coverage_counters.js');
const { PNG, standInHost, tokenRow, standInOutside } = require('./support/stand_ins.js');

const MB = 1024 * 1024;
const SLACK = 12 * MB;              // what the test itself and the engine take
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const flat = (text) => Buffer.from(text).toString();
const longText = (n, size) => flat(String(n).padEnd(size, 'x'));
const picture = (size) => Buffer.concat([PNG, Buffer.alloc(size, 1)]);

v8.setFlagsFromString('--expose-gc');
const gc = vm.runInNewContext('gc');

// Twice, because the engine gives the bytes of a Buffer back only after a collection.
async function used(){
    for(let n = 0; n < 2; n++){
        await sleep(2);
        gc();
    }
    const { heapUsed, external } = process.memoryUsage();
    return heapUsed + external;
}

// Adds entries until the process holds more than the limit allows, or to the end.
async function fill(limit, count, step, add, slack = SLACK){
    if(countersOn){
        for(let n = 1; n <= count; n++) await add(n);
        return;
    }
    const before = await used();
    let grown = 0;
    for(let n = 1; n <= count && grown <= limit + slack; n++){
        await add(n);
        if(n % step === 0) grown = await used() - before;
    }
    expect(grown, 'bytes the process grew by').to.be.at.most(limit + slack);
}

let folder;
function useFolder(){
    beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), 'share-memory-')); });
    afterEach(() => { fs.rmSync(folder, { recursive: true, force: true }); });
}

function previews({ describe = () => null, outside = standInOutside(), drawCard = null, drawing = true } = {}){
    const host = standInHost();
    host.db.doQuery = async (config, sql, args) => {
        host.reads.push(sql);
        const number = Number(String(args[1]).replace('T', ''));
        return [tokenRow('T' + number, { tick_id: number, description: describe(number) })];
    };
    fs.writeFileSync(path.join(folder, 'plain.txt'), '');
    const service = new SharePreviews(host, {
        indexFile: path.join(folder, 'none.html'), origin: 'https://explorer.example', drawing,
        cacheDir: path.join(folder, 'cards'), cacheBytes: 10 * MB, plainTokens: path.join(folder, 'plain.txt')
    }, { outside, drawCard: drawCard || (async () => ({ bytes: Buffer.from('jpeg'), picture: 'none' })) });
    return { service, host };
}

// ---------------------------------------------------- through the real questions

const stamp = (n) => 'STAMP:' + Buffer.concat([PNG, Buffer.from(String(n)), Buffer.alloc(1.5 * MB, n)]).toString('base64');

describe('share: the limits of the memory', function(){
    this.timeout(30000);
    useFolder();

    itAlsoMeasures('asks for many numbers whose tokens carry their picture in the description', async () => {
        const { service } = previews({ describe: stamp });
        await fill(48 * MB, 80, 10, async (n) => {
            expect(await service.card(`/BTC/token-${n}-000000000000.jpg`, '1.1.1.' + n)).to.have.property('moved');
        });
    });

    it('reads a number again when its card was pushed out, and only within the limits', async () => {
        const { service, host } = previews();
        const ask = () => service.card('/BTC/token-7-000000000000.jpg', '1.1.1.1');
        const first = await ask();
        expect(await ask()).to.deep.equal(first);
        expect(host.reads).to.have.length(1);
        service.given.clear();
        expect(await ask()).to.deep.equal(first);
        expect(host.reads).to.have.length(2);
        for(let n = 0; n < 100; n++){ service.given.clear(); await ask(); }
        expect(host.reads).to.have.length(60);
    });

    it('remembers for a minute that a number names nothing', async () => {
        const { service, host } = previews();
        host.db.doQuery = async (config, sql) => { host.reads.push(sql); return []; };
        for(let n = 0; n < 5; n++) expect(await service.card('/BTC/token-7-000000000000.jpg', '1.1.1.1')).to.equal(null);
        expect(host.reads).to.have.length(1);
    });
});

describe('share: the limits of the memory', function(){
    this.timeout(30000);
    useFolder();

    itAlsoMeasures('shows pages whose pictures have very long addresses', async () => {
        const { service } = previews({ describe: (n) => `https://a.example/${longText(n, MB)}.png`,
            outside: { get: async () => ({ bytes: null, waiting: false }) } });
        await fill(48 * MB, 120, 10, async (n) => {
            expect(await service.page('/BTC/token/T' + n)).to.have.property('title', `T${n} on Bitcoin`);
        });
    });

    itAlsoMeasures('meets many pictures with very long addresses that cannot be drawn', async () => {
        const { service } = previews({ drawCard: async (card) => {
            if(card.picture) throw Object.assign(new Error('bad'), { code: 'SHARE_DRAW_FAILED' });
            return { bytes: Buffer.from('plain') };
        } });
        const last = {};
        await fill(4 * MB, 60, 10, async (n) => {
            last.ref = 'url:https://a.example/' + longText(n, MB);
            expect(await service.drawWith({ title: 'T' }, { ref: last.ref }, { bytes: PNG })).to.have.property('withPicture', false);
        });
        last.picture = { url: last.ref.slice(4), ref: last.ref };
        service.load = async () => { throw new Error('asked again'); };
        expect(await service.choose({ pictures: [last.picture] }, 0)).to.deep.equal({ waiting: false });
    });

    itAlsoMeasures('draws many cards with large pictures at once', async () => {
        const stuck = [];
        const { service } = previews({
            describe: (n) => `https://a.example/${n}.png`,
            outside: { get: async () => ({ bytes: picture(4 * MB), waiting: false }) },
            drawCard: () => new Promise((resolve, reject) => stuck.push(reject))
        });
        await fill(64 * MB, 30, 5, (n) => service.page('/BTC/token/T' + n));
        // Once the drawer answers, there is room again.
        service.drawCard = async () => ({ bytes: Buffer.from('jpeg'), picture: 'drawn' });
        stuck.forEach(reject => reject(Object.assign(new Error('busy'), { code: 'SHARE_DRAW_BUSY' })));
        while(service.drawings.size) await sleep(5);
        expect(service.room.used).to.equal(0);
        const tags = await service.page('/BTC/token/T1000');
        expect(await service.card(new URL(tags.image).pathname.replace('/icon/card', ''), '1.1.1.1')).to.have.property('short', false);
    });
});

describe('share: the limits of the memory', function(){
    this.timeout(30000);
    useFolder();

    itMeasures('fetches many large pictures while the folder is slow', async () => {
        const stuck = [];
        const client = { get: async () => ({ status: 200, headers: {}, data: (async function*(){ yield picture(4 * MB); })() }) };
        const outside = new Outside({ axios: client, dns, store: { find: async () => null, put: () => new Promise((resolve) => stuck.push(resolve)) } });
        await fill(76 * MB, 40, 5, async (n) => {
            await outside.get(`https://a${n}.example/x.png`, { until: Date.now() + 20, freshMs: 1000 });
        });
    });

    itMeasures('keeps no very long address and no very long host name while a server is slow', async () => {
        const client = { get: () => new Promise(() => {}) };
        const outside = new Outside({ axios: client, dns });
        await fill(4 * MB, 40, 5, (n) => outside.get(`https://${'a'.repeat(MB)}${n}.example/x.png`, { until: 0, freshMs: 1000 }));
    });

    itAlsoMeasures('counts many clients whose address was cut out of a long header', async () => {
        const count = new MinuteCount(60);
        await fill(8 * MB, 10000, 500, (n) => { expect(count.allow(longText('', 16000).concat(n + '.100.100.100').slice(16000))).to.equal(true); });
        for(let n = 0; n < 59; n++) expect(count.allow('1.1.1.1')).to.equal(true);
        expect(count.allow('1.1.1.1')).to.equal(true);
        expect(count.allow('1.1.1.1')).to.equal(false);
        expect(count.allow('1.1.1.2')).to.equal(true);
    });

    itAlsoMeasures('notes many small files', async () => {
        const none = async () => {};
        const own = { isDirectory: () => true, uid: process.getuid() };
        const store = new FileStore({ dir: folder, limit: 500 * MB, names: OUTSIDE_NAME },
            { fs: { mkdir: none, writeFile: none, rename: none, unlink: none, readdir: async () => [], lstat: async () => own } });
        const one = Buffer.alloc(1);
        await fill(16 * MB, 150000, 10000, (n) => store.put(String(n).padStart(64, '0') + '.bin', one), 4 * MB);
        expect(store.files.size).to.equal(50000);
        expect(store.total).to.equal(50000);
        expect(store.files.has('150000'.padStart(64, '0') + '.bin')).to.equal(true);
    });
});

describe('share: the limits of the memory', function(){
    this.timeout(30000);
    useFolder();

    itAlsoMeasures('looks up many characters in every font', async () => {
        const fonts = Object.keys(FILES).map(font);
        await fill(4 * MB, 60000, 10000, (n) => { for(const one of fonts) one.covers(0x3000 + n); }, 4 * MB);
        expect(font('cjk').covers(0x4e00)).to.equal(true);
    });

    itAlsoMeasures('reads the longest list of plain tokens', async () => {
        const file = path.join(folder, 'long.txt');
        fs.writeFileSync(file, Array.from({ length: 170000 }, (_, n) => n.toString(36).padStart(5, 'A')).join('\n'));
        const plain = new PlainTokens(file);
        await fill(16 * MB, 1, 1, async () => { expect(await plain.has('BTC', 'AAAA1')).to.equal(true); }, 4 * MB);
    });
});

// --------------------------------------------------------- each memory by itself

const entry = (n) => ({ name: 'n', asked: { id: 'T' }, waiting: false, card: { title: 'T', description: longText(n, MB / 4) },
    pictures: [{ url: longText(n, MB / 4), ref: longText(n, MB / 4) }, { bytes: Buffer.alloc(MB / 4, 1), ref: 'sha256:0' }] });
const MEMORIES = {
    pages:    [16, (n) => ({ tags: { title: longText(n, MB / 2), description: 'd' } })],
    given:    [48, entry],
    numbers:  [4,  (n) => longText(n, MB / 4)],
    short:    [32, () => Buffer.alloc(MB, 1)],
    unusable: [4,  () => true, 'long key'],
    broken:   [4,  () => true, 'long key']
};

describe('share: the limits of the memory', function(){
    this.timeout(30000);
    useFolder();

    for(const [name, [limit, value, longKey]] of Object.entries(MEMORIES))
        itAlsoMeasures(`holds "${name}" below ${limit} MB, its keys counted`, async () => {
            const { service } = previews();
            await fill(limit * MB, 200, 20, (n) => { service[name].set(longKey ? longText(n, MB / 2) : 'k' + n, value(n)); });
            expect(service[name].size).to.be.above(0);
            expect(service[name].calculatedSize).to.be.within(limit * MB / 2, limit * MB);
        });

    itAlsoMeasures('holds the pictures as fetched below 32 MB, however small they are', async () => {
        const outside = new Outside({ axios: {}, dns });
        await fill(32 * MB, 300000, 20000, (n) => { outside.recent.set(String(n).padStart(64, '0') + '.bin', { bytes: Buffer.alloc(1), at: n }); });
        outside.recent.clear();
        await fill(32 * MB, 30, 5, (n) => { outside.recent.set('k' + n, { bytes: picture(4 * MB), at: n }); });
        expect(outside.recent.calculatedSize).to.be.within(16 * MB, 32 * MB);
    });

    it('does not keep what is larger than a whole memory', () => {
        const { service } = previews();
        service.pages.set('k', { tags: { title: 'small' } });
        service.pages.set('k', { tags: { title: longText(1, 20 * MB) } });
        expect(service.pages.get('k')).to.equal(undefined);
    });

    it('names the sum of all limits in the deploy notes', () => {
        const { LIMITS } = require('../../../src/share/memory.js');
        const sum = Object.values(LIMITS).reduce((all, one) => all + one, 0) / MB;
        const notes = fs.readFileSync(path.join(__dirname, '../../../deploy/README.md'), 'utf8').replace(/\s+/g, ' ');
        expect(notes).to.include(`at most ${sum} MB of the process's memory`);
    });
});
