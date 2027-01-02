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
 * XChain Explorer - how often and how the icon worker asks for a known file again
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const { png } = require('../share/draw/support/pictures.js');
const { Recheck, shortHash } = require('../../../src/icons/recheck.js');
const { HourBudget } = require('../../../src/icons/hour_budget.js');
const { HOUR, standInChain, iconWorld } = require('./support/world.js');

const MINUTE = 60 * 1000;
const RED = [255, 0, 0, 255];
const BLUE = [0, 0, 255, 255];
const plainPng = (colour) => png(40, 40, () => colour);

// A web server's file with a version, which it keeps to itself when asked about that version.
function versioned(bytes, { etag, modified } = {}){
    const file = { bytes, etag, modified, seen: [] };
    file.answer = (req, res) => {
        const { 'if-none-match': none, 'if-modified-since': since } = req.headers;
        const same = none ? none === file.etag : Boolean(since) && since === file.modified;
        file.seen.push({ none, since, status: same ? 304 : 200 });
        res.writeHead(same ? 304 : 200, { ...(file.etag ? { ETag: file.etag } : {}), ...(file.modified ? { 'Last-Modified': file.modified } : {}) });
        res.end(same ? undefined : file.bytes);
    };
    return file;
}
const DATE = 'Fri, 01 Jan 2027 00:00:00 GMT';
const LATER = 'Fri, 01 Jan 2027 08:00:00 GMT';

describe('icon worker: the hourly question', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    for(const [name, first, second] of [['ETag', { etag: '"one"' }, { etag: 'W/"two"' }], ['Last-Modified', { modified: DATE }, { modified: LATER }], ['neither', {}, {}]]){
        it(`asks once an hour only for a newer picture, from a server that knows ${name}`, async () => {
            const file = versioned(plainPng(RED), first);
            at.world.files['/a.png'] = file.answer;
            const setup = await start(standInChain(new Map([['A', at.world.url('/a.png')]])));
            await setup.worker.round();
            const mark = marks(setup).get('A');
            expect(await setup.later(HOUR - 1)).to.include({ asked: 0, looked: 0 });
            expect(await setup.later(1)).to.include({ asked: 1, silent: 0, looked: 0 });
            const again = { none: first.etag, since: first.modified, status: name === 'neither' ? 200 : 304 };
            expect(file.seen).to.deep.equal([{ none: undefined, since: undefined, status: 200 }, again]);
            expect(marks(setup).get('A')).to.equal(mark);

            Object.assign(file, { bytes: plainPng(BLUE) }, second);
            expect(await setup.later(HOUR)).to.include({ asked: 1, looked: 1, failed: 0 });
            expect(marks(setup).get('A')).to.not.equal(mark);
            expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(BLUE);
            expect(file.seen).to.have.length(3);
            expect(await setup.later(HOUR)).to.include({ asked: 1, looked: 0 });
            expect(file.seen[3]).to.deep.equal({ none: second.etag, since: second.modified, status: name === 'neither' ? 200 : 304 });
        });
    }

    it('asks the info file the same way, and follows it to another picture', async () => {
        const info = (name) => Buffer.from(JSON.stringify({ name: 'A', images: [{ type: 'icon', data: at.world.url(name) }] }));
        const file = versioned(info('/red.png'), { etag: '"one"' });
        Object.assign(at.world.files, { '/info.png': file.answer, '/red.png': plainPng(RED), '/blue.png': plainPng(BLUE) });
        const setup = await start(standInChain(new Map([['A', at.world.url('/info.png')]])));
        await setup.worker.round();
        expect(await setup.later(HOUR)).to.include({ asked: 2, looked: 0 });
        Object.assign(file, { bytes: info('/blue.png'), etag: '"two"' });
        expect(await setup.later(HOUR)).to.include({ asked: 2, looked: 1, failed: 0 });
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(BLUE);
        at.world.asked.length = 0;
        await setup.later(HOUR);
        expect(at.world.asked.sort()).to.deep.equal(['/blue.png', '/info.png']);
    });
});

describe('icon worker: who is asked again', function(){
    this.timeout(20000);
    const at = iconWorld();
    const { start, marks, iconOf } = at;

    it('asks one address once for all tokens that name it, and brings a new picture once', async () => {
        at.world.files['/a.png'] = plainPng(RED);
        const setup = await start(standInChain(new Map(Array.from({ length: 30 }, (_, n) => ['T' + n, at.world.url('/a.png')]))));
        await setup.worker.round();
        at.world.asked.length = 0;
        expect(await setup.later(HOUR)).to.include({ asked: 1, looked: 0 });
        at.world.files['/a.png'] = plainPng(BLUE);
        expect(await setup.later(HOUR)).to.include({ asked: 1, looked: 30, failed: 0 });
        expect(at.world.asked).to.have.length(2);
        expect(new Set(marks(setup).values()).size).to.equal(1);
        expect(iconOf(setup, 'T29').at(128, 128)).to.deep.equal(BLUE);
    });

    it('takes the named icon as soon as it can be had, although the large picture stood in', async () => {
        at.world.files['/large.png'] = plainPng(RED);
        at.world.files['/info.png'] = { images: [{ type: 'large', data: at.world.url('/large.png') }, { type: 'icon', data: at.world.url('/icon.png') }] };
        const setup = await start(standInChain(new Map([['A', at.world.url('/info.png')]])));
        await setup.worker.round();
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(RED);
        expect(await setup.later(HOUR)).to.include({ asked: 3, silent: 1, looked: 0 });
        at.world.files['/icon.png'] = plainPng(BLUE);
        expect(await setup.later(HOUR)).to.include({ asked: 3, silent: 0, looked: 1 });
        expect(iconOf(setup, 'A').at(128, 128)).to.deep.equal(BLUE);
    });

    it('remembers the questions over a restart, and asks nobody about a picture no token names', async () => {
        const file = versioned(plainPng(RED), { etag: '"one"' });
        at.world.files['/a.png'] = file.answer;
        const tokens = new Map([['A', at.world.url('/a.png')]]);
        const first = await start(standInChain(tokens));
        await first.worker.round();
        const second = await start(standInChain(tokens), { dir: first.dir });
        expect(await second.later(HOUR)).to.include({ asked: 1, looked: 0 });
        expect(file.seen[1]).to.include({ none: '"one"', status: 304 });
        tokens.set('A', 'only words');
        expect(await second.later(HOUR)).to.include({ asked: 0, icons: 0 });
    });

    it('never sends back a version that is no version', async () => {
        const seen = [];
        at.world.files['/a.png'] = (req, res) => { seen.push(req.headers); res.writeHead(200, { ETag: 'not in quotes', 'Last-Modified': 'yesterday' }).end(plainPng(RED)); };
        const setup = await start(standInChain(new Map([['A', at.world.url('/a.png')]])));
        await setup.worker.round();
        expect(await setup.later(HOUR)).to.include({ asked: 1, silent: 0, looked: 0 });
        expect(seen[1]).to.not.have.any.keys('if-none-match', 'if-modified-since');
    });
});

describe('icon worker: questions over the hours', () => {
    // So many addresses, each with one token, and an outside world that only counts.
    async function askingAbout(count, { next = null, cost } = {}){
        const [began, asked] = [Date.UTC(2027, 0, 1), []];
        const clock = { now: began };
        const outside = { get: async (address) => { asked.push({ address, at: clock.now }); return { bytes: null, url: address }; } };
        const budget = new HourBudget({ now: () => clock.now, outside });
        await budget.open();
        const recheck = new Recheck({ now: () => clock.now, budget });
        const places = new Map([['BTC', { coin: 'BTC', said: new Map(), tokens: new Map() }]]);
        const place = places.get('BTC');
        for(let n = 0; n < count; n++){
            const [address, trail] = [`https://a.example/${n}.png`, []];
            recheck.writeDown(trail, { address });
            Object.assign(trail[0], { hash: 'same', cost, ...(next === null ? {} : { next: began + next }) });
            place.said.set('T' + n, address);
            place.tokens.set('T' + n, { said: shortHash(address), sources: trail });
        }
        const rounds = async (number) => {
            for(let n = 0; n < number; n++){ budget.startRound(); for(const one of recheck.due(places)) await recheck.ask(one, 0); clock.now += 5 * MINUTE; }
        };
        return { recheck, budget, places, asked, rounds, in: (from, to) => asked.filter(({ at }) => at >= began + from && at < began + to) };
    }

    it('asks every address once in every hour, some of them in every round', async () => {
        const world = await askingAbout(600);
        await world.rounds(36);
        for(const hour of [1, 2]){
            const questions = world.in(hour * HOUR, (hour + 1) * HOUR);
            expect(questions).to.have.length(600);
            expect(new Set(questions.map(({ address }) => address)).size).to.equal(600);
            for(let n = 0; n < 12; n++) expect(world.in(hour * HOUR + n * 5 * MINUTE, hour * HOUR + (n + 1) * 5 * MINUTE).length).to.be.within(20, 90);
        }
    });

    it('asks no more than 2,000 in any hour, and each of 5,000 within two and three quarters', async function(){
        this.timeout(20000);
        const world = await askingAbout(5000);
        await world.rounds(72);
        for(let start = 0; start < 5 * HOUR; start += 5 * MINUTE) expect(world.in(start, start + HOUR).length).to.be.at.most(2000);
        expect(new Set(world.in(3 * HOUR, 5.75 * HOUR).map(({ address }) => address)).size).to.equal(5000);
    });

    it('works off a standstill slowly', async () => {
        const world = await askingAbout(1900, { next: -24 * HOUR });
        await world.rounds(1);
        expect(world.asked).to.have.length(164);
        await world.rounds(11);
        expect(new Set(world.asked.map(({ address }) => address)).size).to.equal(1900);
    });

    it('keeps to 2,000 an hour up to 48,000 addresses, and above that to what once a day takes', async function(){
        this.timeout(20000);
        for(const [count, cost, hours, perHour] of [[4, 1, 1, 2000], [1960, 1, 1, 2000], [9800, 1, 5, 2000], [4900, 2, 5, 2000], [48000, 1, 24.49, 2000], [96000, 1, 24, 4040], [49000, 2, 24, 4124]]){
            const { recheck, budget, places } = await askingAbout(count, { cost });
            recheck.due(places);
            expect([Math.round(recheck.spacing / HOUR * 100) / 100, budget.perHour], String(count)).to.deep.equal([hours, perHour]);
        }
    });
});
