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
 * XChain Explorer - the icon route
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const request = require('supertest');
const { expect } = require('chai');
const { methods, useHostBindings } = require('../../../src/explorer/mount/icons.js');
const { IconStore } = require('../../../src/icons/store.js');
const { iconSettings } = require('../../../src/icons/settings.js');
const { pictureFile, markOf, keyOf } = require('../../../src/icons/names.js');
const { tempFolder, filesBelow } = require('../icons/support/world.js');

const SHIPPED = path.join(__dirname, '../../../src/content/icons');
const DEFAULT_LOGO = fs.readFileSync(path.join(SHIPPED, 'default.png'));
const LONG = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=300';
const PLACE = 'BTC/mainnet';
const large = (name) => Buffer.from('large picture of ' + name);
const small = (name) => Buffer.from('small picture of ' + name);

// An explorer's icon route over a folder with an icon for each of these names.
async function explorerWith(names, { plain = [] } = {}){
    const dir = tempFolder();
    const store = new IconStore(dir);
    await store.open();
    const tokens = new Map();
    for(const name of names){
        const mark = markOf(large(name));
        await store.putIcon(PLACE, name, mark, { large: large(name), small: small(name) });
        tokens.set(name, { mark });
    }
    for(const name of plain) tokens.set(name, { plain: true });
    await store.save(PLACE, tokens);
    useHostBindings({ configEnv: () => ({ EXPLORER_ICON_DIR: dir }) });
    const host = Object.create(methods);
    const app = express();
    app.use('/icon', (req, res) => host.processIconRequest(req, res));
    return { dir, store, tokens, host, get: (address) => request(app).get(address).buffer().parse((res, done) => {
        const parts = []; res.on('data', part => parts.push(part)); res.on('end', () => done(null, Buffer.concat(parts))); }) };
}
const address = (name, query = '') => `/icon/${PLACE}/${encodeURIComponent(name)}.png${query}`;

describe('XChainExplorer#processIconRequest', () => {
    it('answers with the icon in both sizes, and for a year only under its mark', async () => {
        const { get } = await explorerWith(['GOLD']);
        const mark = markOf(large('GOLD'));
        const plain = await get(address('GOLD'));
        expect(plain.status).to.equal(200);
        expect(plain.headers['content-type']).to.equal('image/png');
        expect(plain.headers['cache-control']).to.equal(SHORT);
        expect(plain.body.equals(large('GOLD'))).to.equal(true);
        expect((await get(address('GOLD', '?s=64'))).body.equals(small('GOLD'))).to.equal(true);
        expect((await get(address('GOLD', '?v=' + mark))).headers['cache-control']).to.equal(LONG);
        const other = await get(address('GOLD', '?v=' + '0'.repeat(12)));
        expect(other.headers['cache-control']).to.equal(SHORT);
        expect(other.body.equals(large('GOLD'))).to.equal(true);
    });

    it('answers a list of 100 tokens without an icon with 100 pictures and no redirect', async () => {
        const { get } = await explorerWith([]);
        const answers = await Promise.all(Array.from({ length: 100 }, (_, n) => get(address('TOKEN' + n))));
        expect(answers.every(({ status, body }) => status === 200 && body.equals(DEFAULT_LOGO))).to.equal(true);
        expect(answers[0].headers['cache-control']).to.equal(SHORT);
    });

    it('answers a browser that has the picture with 304', async () => {
        const { get } = await explorerWith(['GOLD']);
        const { etag } = (await get(address('GOLD'))).headers;
        expect((await get(address('GOLD')).set('If-None-Match', etag)).status).to.equal(304);
    });

    it('still serves the logos that ship with the explorer, and the default logo itself', async () => {
        const { get } = await explorerWith([]);
        const logo = await get('/icon/BTC/mainnet/BTC.png');
        expect(logo.body.equals(fs.readFileSync(path.join(SHIPPED, 'BTC/mainnet/BTC.png')))).to.equal(true);
        expect((await get('/icon/default.png')).body.equals(DEFAULT_LOGO)).to.equal(true);
    });

    it('works without any icon folder', async () => {
        const { get } = await explorerWith([], { env: { EXPLORER_ICON_DIR: '/nowhere/at/all' } });
        expect((await get(address('GOLD'))).body.equals(DEFAULT_LOGO)).to.equal(true);
        expect(JSON.parse((await get('/icon/BTC/mainnet/index.json')).body).icons.map(([tick]) => tick)).to.deep.equal(['BTC']);
    });
});

describe('XChainExplorer#processIconRequest, names', () => {
    const NAMES = ['A/B', 'a/b', '../../../etc/passwd', '..', '.', '.state', 'A%2FB', '100%', '#1', 'a?b', 'GOLD', 'gold', 'Gold', 'x.png', 'index', 'index.json',
        'default', '__proto__', 'constructor', 'CON', 'a b', ' ', 'ünï🙂', 'a\\b', 'a\nb', '$$$$78324%@##*(@#', 'L'.repeat(250), '-rf', '~', '_'];

    it('gives every name its own file, whatever is in it, also where capital letters do not count', async () => {
        const { dir, get } = await explorerWith(NAMES);
        const files = filesBelow(path.join(dir, PLACE)).filter(name => name !== 'index.json');
        expect(files).to.have.length(NAMES.length * 2);
        expect(files.every(name => /^[0-9a-f]{2}\/[0-9a-f]{40}-[0-9a-f]{12}(-64)?\.png$/.test(name))).to.equal(true);
        expect(new Set(files.map(name => name.toLowerCase())).size).to.equal(files.length);
        for(const name of NAMES){
            const inPath = await get(address(name));
            // A path that leads upwards is refused; the name still has an address behind the "?".
            if(name === '../../../etc/passwd') expect(inPath.status).to.equal(403);
            else if(name !== '__proto__') expect(inPath.body.equals(large(name)), name).to.equal(true);
            const behind = await get(`/icon/${PLACE}/_.png?t=${encodeURIComponent(name)}`);
            expect(behind.body.equals(large(name)), name).to.equal(true);
        }
        const index = JSON.parse((await get(`/icon/${PLACE}/index.json`)).body).icons.map(([tick]) => tick);
        expect(index).to.include.members(NAMES);
    });

    it('never leaves the folder and never serves the notes of the worker', async () => {
        const { host, get, dir } = await explorerWith(['GOLD']);
        expect(fs.existsSync(path.join(dir, '.state/BTC-mainnet.json'))).to.equal(true);
        const answer = async (raw) => {
            const seen = { status: 200 };
            const res = { set: () => res, status: (code) => { seen.status = code; return res; }, json: () => res, type: () => res, vary: () => res,
                sendFile: (file, options, done) => { seen.file = file; done(); } };
            await host.processIconRequest({ path: raw, headers: {} }, res);
            return seen;
        };
        for(const raw of ['/../../../etc/passwd', '/%2E%2E%2F%2E%2E%2Fetc%2Fpasswd', '/BTC/../../x.png', '/', '/icon/../..'])
            expect((await answer(raw)).status, raw).to.equal(403);
        for(const raw of ['/.state/BTC-mainnet.json', '/BTC/mainnet/../../.state/x', '/BAD%ZZ.png', '/BTC/nowhere/GOLD.png', '/XYZ/mainnet/GOLD.png', '/a%00b.png', '/README.md', '/.htaccess'])
            expect(await answer(raw), raw).to.deep.equal({ status: 200, file: 'default.png' });
        expect((await get('/icon/.state/BTC-mainnet.json')).body.equals(DEFAULT_LOGO)).to.equal(true);
    });
});

describe('XChainExplorer#processIconRequest, changes', () => {
    it('shows a new icon, and the default logo for one that was taken away or is on the list', async () => {
        const { get, host, store, tokens } = await explorerWith(['GOLD', 'SOLD'], { plain: ['LISTED', 'BTC'] });
        let clock = Date.now();
        host.iconShelf().shelf.now = () => clock;
        expect((await get(address('LISTED'))).body.equals(DEFAULT_LOGO)).to.equal(true);
        expect((await get(address('BTC'))).body.equals(DEFAULT_LOGO)).to.equal(true);
        const old = markOf(large('GOLD'));
        const mark = markOf(large('NEW'));
        await store.putIcon(PLACE, 'GOLD', mark, { large: large('NEW'), small: small('NEW') });
        tokens.set('GOLD', { mark });
        tokens.delete('SOLD');
        await store.save(PLACE, tokens);
        await store.sweep(PLACE, tokens);
        clock += 60000;
        const now = await get(address('GOLD', '?v=' + old));
        expect(now.body.equals(large('NEW'))).to.equal(true);
        expect(now.headers['cache-control']).to.equal(SHORT);
        expect((await get(address('SOLD'))).body.equals(DEFAULT_LOGO)).to.equal(true);
    });

    it('never calls the wrong bytes permanent while a copy is being renewed', async () => {
        const { dir, get } = await explorerWith(['GOLD']);
        const mark = markOf(large('GOLD'));
        fs.renameSync(path.join(dir, pictureFile(PLACE, 'GOLD', mark)), path.join(dir, 'aside'));
        const answer = await get(address('GOLD', '?v=' + mark));
        expect(answer.body.equals(DEFAULT_LOGO)).to.equal(true);
        expect(answer.headers['cache-control']).to.equal(SHORT);
    });

    it('keeps the last good index when the new one cannot be read', async () => {
        const { dir, get, host } = await explorerWith(['GOLD']);
        let clock = Date.now();
        host.iconShelf().shelf.now = () => clock;
        host.iconShelf().shelf.log = null;
        await get(address('GOLD'));
        for(const broken of ['{"v":1,"ico', '[]', '{"v":2,"icons":[]}']){
            fs.writeFileSync(path.join(dir, PLACE, 'index.json'), broken);
            clock += 60000;
            expect((await get(address('GOLD'))).body.equals(large('GOLD')), broken).to.equal(true);
        }
    });

    it('sends the index packed, with a short life, and looks at the file once for a hundred questions', async () => {
        const { get, host } = await explorerWith(['GOLD']);
        const { shelf } = host.iconShelf();
        let looks = 0;
        shelf.fs = { ...fs.promises, stat: (file) => { looks++; return fs.promises.stat(file); } };
        const packed = await get(`/icon/${PLACE}/index.json`).set('Accept-Encoding', 'gzip');
        expect(packed.headers['content-encoding']).to.equal('gzip');
        expect(packed.headers['cache-control']).to.equal('public, max-age=120');
        expect(new Map(JSON.parse(packed.body).icons).get('GOLD')).to.equal(markOf(large('GOLD')));
        await Promise.all(Array.from({ length: 100 }, () => get(address('GOLD'))));
        expect(looks).to.equal(1);
        expect((await get('/icon/BTC/nowhere/index.json')).status).to.equal(404);
    });
});

describe('icon settings', () => {
    it('is off unless it is switched on, and keeps its folder outside the release', () => {
        for(const value of [undefined, '', '0', 'off', 'false', 'maybe']) expect(iconSettings({ EXPLORER_ICON_WORKER: value }).on, value).to.equal(false);
        for(const value of ['1', 'true', 'on', 'yes']) expect(iconSettings({ EXPLORER_ICON_WORKER: value }).on, value).to.equal(true);
        const { dir } = iconSettings({});
        expect(dir).to.equal('/var/lib/xchain-icons');
        expect(() => iconSettings({ EXPLORER_ICON_DIR: 'icons' })).to.throw(/absolute/);
    });

    it('has one key for one name', () => {
        expect(keyOf('GOLD')).to.match(/^[0-9a-f]{40}$/).and.not.equal(keyOf('gold'));
    });
});
