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
 * XChain Explorer - every request of the icon worker counts, and new tokens go first
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { png } = require('../share/draw/support/pictures.js');
const { HourBudget } = require('../../../src/icons/hour_budget.js');
const { IconStore } = require('../../../src/icons/store.js');
const { PlainTokens } = require('../../../src/share/plain_tokens.js');
const { HOUR, tempFolder, standInChain, iconWorld } = require('./support/world.js');

const MINUTE = 60 * 1000;
const RED = png(40, 40, () => [255, 0, 0, 255]);
const quickDrawer = { draw: async (bytes) => ({ large: bytes, small: bytes }), close: async () => {} };
const errorOf = async (promise) => { try { await promise; return null; } catch(error){ return error; } };

// The most requests any sixty minutes held.
function mostInAnHour(times){
    let most = 0;
    for(let from = 0, to = 0; to < times.length; to++){
        while(times[from] <= times[to] - HOUR) from++;
        most = Math.max(most, to - from + 1);
    }
    return most;
}

// So many tokens, each with an info file and a picture, all of which change at each version.
function manyTokens(count){
    const world = { version: 1, sent: [], tokens: new Map(), name: (n) => ['T' + n, `https://info.example/${n}.json`] };
    for(let n = 0; n < count; n++) world.tokens.set(...world.name(n));
    world.outside = { get: async (address) => {
        world.sent.push({ address, at: world.clock.now });
        const n = /\/(\w+)\.(?:json|png)$/.exec(address)[1];
        const info = { name: n, description: String(world.version), images: [{ type: 'icon', data: `https://pictures.example/${n}.png` }] };
        return { url: address, bytes: address.endsWith('.json') ? Buffer.from(JSON.stringify(info)) : Buffer.from(`pixels ${n} ${world.version}`) };
    } };
    world.times = (from = 0) => world.sent.map(({ at }) => at).filter(at => at >= from);
    return world;
}

async function startMany(at, count){
    const world = manyTokens(count);
    world.start = async (dir) => {
        const setup = await at.start(standInChain(world.tokens), { outside: world.outside, drawer: quickDrawer, dir });
        // Thousands of files would only make the test slow.
        setup.store.putIcon = async () => {};
        return setup;
    };
    world.setup = await world.start();
    world.clock = world.setup.clock;
    return world;
}

describe('icon worker: at most 2,000 requests in any hour', function(){
    this.timeout(60000);
    const at = iconWorld();
    const many = (count) => startMany(at, count);

    it('counts the pictures behind changed info files, and drops none of them', async () => {
        const world = await many(1000);
        await world.setup.worker.round();
        expect(world.sent).to.have.length(2000);
        world.version = 2;
        const changed = world.clock.now += HOUR;
        for(let n = 0; n < 12; n++){ await world.setup.worker.round(); world.clock.now += 5 * MINUTE; }
        expect(world.times(changed).length).to.be.within(1900, 2000);
        for(let n = 0; n < 24; n++){ await world.setup.worker.round(); world.clock.now += 5 * MINUTE; }
        expect(mostInAnHour(world.times())).to.be.at.most(2000);
        const brought = new Set(world.sent.filter(({ address, at: time }) => time >= changed && address.endsWith('.png')).map(({ address }) => address));
        expect(brought.size).to.equal(1000);
        const notes = JSON.parse(fs.readFileSync(path.join(world.setup.dir, '.state/BTC-mainnet.json'), 'utf8')).tokens;
        expect(notes.filter(([, token]) => token.fails)).to.have.length(0);
    });

    it('brings the icon of a new token within fifteen minutes while 2,000 questions are due', async () => {
        const world = await many(1000);
        await world.setup.worker.round();
        world.version = 2;
        world.clock.now += HOUR;
        const waits = [];
        for(let n = 0; n < 36; n++){
            // It comes right after a round, which is the worst moment.
            await world.setup.worker.round();
            const [tick, address] = world.name('new' + n);
            world.tokens.set(tick, address);
            const came = world.clock.now;
            while(!(world.setup.token(tick) || {}).mark){ world.clock.now += 5 * MINUTE; await world.setup.worker.round(); }
            waits.push((world.clock.now - came) / MINUTE);
        }
        expect(Math.max(...waits)).to.be.at.most(15);
        expect(mostInAnHour(world.times())).to.be.at.most(2000);
    });

});

describe('icon worker: the count over the hours and over a restart', function(){
    this.timeout(60000);
    const at = iconWorld();
    const many = (count) => startMany(at, count);

    it('takes more new tokens than an hour has room for one hour after the other', async () => {
        const world = await many(2500);
        expect(await world.setup.worker.round()).to.include({ looked: 1000, failed: 0, left: 1500, icons: 1000 });
        expect(await world.setup.later(HOUR - 1)).to.include({ looked: 0, asked: 0, left: 1500 });
        expect(await world.setup.later(1)).to.include({ looked: 1000, left: 500 + 164, icons: 2000 });
        expect(await world.setup.later(HOUR)).to.include({ looked: 500, failed: 0, icons: 2500 });
        expect(mostInAnHour(world.times())).to.be.at.most(2000);
    });

    it('still counts after a restart, after a crash, and without a count that can be read', async () => {
        const world = await many(1100);
        await world.setup.worker.round();
        const count = path.join(world.setup.dir, '.state/fetches.json');
        const again = async (limit, requests = 0) => {
            const next = await world.start(world.setup.dir);
            next.clock.now = world.clock.now;
            const before = world.sent.length;
            expect(await next.worker.round(), limit).to.include({ failed: 0 });
            expect(world.sent.length - before, limit).to.equal(requests);
            return next;
        };
        await again('crash');
        await world.setup.worker.stop();
        await again('stop');
        // Only what is kept for new tokens is left then.
        fs.writeFileSync(count, '{"v":1,"at":"none"}');
        await again('unreadable', 40);
        fs.renameSync(count, count + '.aside');
        const last = await again('missing', 40);
        await again('a restart after that');
        last.clock.now += HOUR;
        expect(await last.worker.round()).to.include({ failed: 0, icons: 1100 });
    });
});

describe('icon worker: a saved count from a wrong clock', () => {
    const now = Date.UTC(2027, 0, 1);
    const clock = { now };
    const opened = async (saved) => {
        clock.now = now;
        const budget = new HourBudget({ now: () => clock.now, notes: { load: async () => saved, save: async () => {} }, outside: {} });
        await budget.open();
        return budget;
    };

    it('holds nobody up for longer than an hour when it lies in the future', async () => {
        const budget = await opened({ at: [...Array(950).fill(now - HOUR / 2), ...Array(1000).fill(Date.UTC(2099, 0, 1))], ahead: 50 });
        expect([budget.used(), budget.may(true)]).to.deep.equal([2000, false]);
        clock.now = now + HOUR / 2;
        expect([budget.used(), budget.may(true)]).to.deep.equal([1050, true]);
        clock.now = now + HOUR;
        expect(budget.used()).to.equal(0);
    });

    it('does not count what lies more than an hour back', async () => {
        const budget = await opened({ at: [-1e300, 0, now - HOUR, now - HOUR + 1], ahead: 0 });
        expect(budget.used()).to.equal(1);
    });

    it('takes the larger hour of very many addresses as used when the count is missing', async () => {
        const budget = new HourBudget({ now: () => now, notes: { load: async () => { throw new Error('gone'); }, save: async () => {} }, outside: {} });
        budget.plan(100000, 120000);
        await budget.open();
        expect([budget.perHour, budget.used(), budget.may(true), budget.may(false)]).to.deep.equal([5040, 5000, true, false]);
    });
});

describe('icon worker: what counts as a request', function(){
    this.timeout(20000);
    const at = iconWorld();
    const moved = (to) => (req, res) => res.writeHead(302, { Location: to }).end();

    it('counts every redirect, and stops before the one the hour has no room for', async () => {
        Object.assign(at.world.files, { '/a.png': moved('/b.png'), '/b.png': moved('/c.png'), '/c.png': RED, '/d.png': RED });
        const tokens = new Map([['A', at.world.url('/a.png')]]);
        const setup = await at.start(standInChain(tokens), { limits: { mostPerHour: 5, forNew: 3 } });
        expect(await setup.worker.round()).to.include({ looked: 1, icons: 1 });
        expect(setup.worker.budget.used()).to.equal(3);
        tokens.set('B', at.world.url('/a.png?2'));
        at.world.files['/a.png?2'] = moved('/b.png');
        expect(await setup.later(5 * MINUTE)).to.include({ looked: 0, failed: 0, left: 1 });
        expect(at.world.asked).to.deep.equal(['/a.png', '/b.png', '/c.png', '/a.png?2', '/b.png']);
        expect(setup.token('B')).to.equal(undefined);
        expect(await setup.later(HOUR)).to.include({ looked: 1, failed: 0, icons: 2 });
    });

    it('leaves the last requests of the hour to new tokens, and lets nothing pass one that waits', async () => {
        const sent = [];
        const budget = new HourBudget({ now: () => 0, outside: { get: async (address) => sent.push(address) } }, { mostPerHour: 10, forNew: 4, roundMs: HOUR });
        await budget.open();
        const refused = async (fresh) => { const error = await errorOf(budget.get(fresh ? 'new' : 'old', {}, { fresh })); return Boolean(error && error.notNow); };
        for(let n = 0; n < 6; n++) expect(await refused(false)).to.equal(false);
        expect(await refused(false)).to.equal(true);
        for(let n = 0; n < 4; n++) expect(await refused(true)).to.equal(false);
        expect(await refused(true)).to.equal(true);
        expect(sent).to.have.length(10);
        budget.perHour = 100;
        expect([await refused(false), await refused(true)]).to.deep.equal([true, false]);
        budget.startRound();
        expect(await refused(false)).to.equal(false);
    });

    it('gives one token forty requests at most, and calls that its own failure', async () => {
        const images = Array.from({ length: 6 }, (_, n) => ({ type: 'icon', data: at.world.url(`/info${n}.png`) }));
        at.world.files['/info.png'] = { name: 'A', images };
        for(let n = 0; n < 6; n++) at.world.files[`/info${n}.png`] = { name: 'B', images: Array.from({ length: 6 }, (_, k) => ({ type: 'icon', data: at.world.url(`/loop${n}${k}.png`) })) };
        for(let n = 0; n < 6; n++) for(let k = 0; k < 6; k++) at.world.files[`/loop${n}${k}.png`] = moved(`/gone${n}${k}.png`);
        const setup = await at.start(standInChain(new Map([['A', at.world.url('/info.png')]])));
        expect(await setup.worker.round()).to.include({ looked: 1, failed: 1 });
        expect(at.world.asked).to.have.length(40);
    });

    it('sends nothing when the count cannot be written', async () => {
        at.world.files['/a.png'] = RED;
        const setup = await at.start(standInChain(new Map([['A', at.world.url('/a.png')]])));
        await setup.worker.budget.open();
        const { save } = setup.store.fetches;
        setup.store.fetches.save = async () => { throw new Error('disk full'); };
        expect(await setup.worker.round()).to.include({ looked: 0, failed: 0, left: 1 });
        expect(at.world.asked).to.deep.equal([]);
        setup.store.fetches.save = save;
        expect(await setup.worker.round()).to.include({ looked: 1, icons: 1 });
    });
});

describe('icon worker: what cannot be read is not "nothing"', function(){
    this.timeout(20000);
    const at = iconWorld();

    it('takes no icon away when its own index or notes cannot be read', async () => {
        at.world.files['/a.png'] = RED;
        const chain = standInChain(new Map([['A', at.world.url('/a.png')]]));
        const first = await at.start(chain);
        await first.worker.round();
        const mark = at.marks(first).get('A');
        at.world.files['/a.png'] = 404;
        const index = path.join(first.dir, 'BTC/mainnet/index.json');
        fs.renameSync(index, index + '.aside');
        fs.mkdirSync(index);
        const second = await at.start(chain, { dir: first.dir });
        expect(await second.worker.round()).to.include({ due: 0, icons: 0 });
        fs.renameSync(index, index + '.folder');
        fs.renameSync(index + '.aside', index);
        fs.writeFileSync(path.join(first.dir, '.state/BTC-mainnet.json'), '{"v":1}');
        expect(await second.later(5 * MINUTE)).to.include({ looked: 1, failed: 1, icons: 1 });
        expect(at.marks(second).get('A')).to.equal(mark);
        expect(at.iconOf(second, 'A').at(128, 128)).to.deep.equal([255, 0, 0, 255]);
    });

    it('fetches nothing until the list of tokens with the default logo was read once', async () => {
        at.world.files['/a.png'] = RED;
        const setup = await at.start(standInChain(new Map([['A', at.world.url('/a.png')], ['B', at.world.url('/a.png')]])));
        const file = path.join(tempFolder(), 'plain.txt');
        setup.worker.plain = new PlainTokens(file, { now: () => setup.clock.now });
        expect(await setup.worker.round()).to.include({ due: 0, looked: 0, icons: 0 });
        expect(at.world.asked).to.deep.equal([]);
        fs.writeFileSync(file, 'BTC/A\n');
        expect(await setup.later(5 * MINUTE)).to.include({ looked: 1, icons: 1 });
        expect(at.marks(setup).get('A')).to.equal('');
        fs.renameSync(file, file + '.gone');
        expect(await setup.later(5 * MINUTE)).to.include({ looked: 0, icons: 1 });
    });

    it('refuses a count that is no count', async () => {
        const store = new IconStore(tempFolder());
        await store.open();
        expect(await errorOf(store.fetches.load()), 'missing').to.be.an('error');
        await store.fetches.save({ at: [1, 2], ahead: 3 });
        expect(await store.fetches.load()).to.deep.equal({ at: [1, 2], ahead: 3 });
        for(const text of ['', '{}', 'null', '{"v":1,"at":[null],"ahead":0}', '{"v":1,"at":[],"ahead":-1}', '{"v":1,"at":[]}']){
            fs.writeFileSync(path.join(store.dir, '.state/fetches.json'), text);
            expect(await errorOf(store.fetches.load()), text).to.be.an('error');
        }
    });
});
