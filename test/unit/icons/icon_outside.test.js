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
 * XChain Explorer - what the icon worker asks outside servers
 *
 ********************************************************************/

'use strict';

const { expect } = require('chai');
const sinon = require('sinon');
const { Outside } = require('../../../src/icons/outside.js');
const { GIF_START_BYTES } = require('../../../src/share/outside.js');
const { findIcon } = require('../../../src/icons/find.js');
const { sha256 } = require('../../../src/icons/names.js');
const { gif, png } = require('../share/draw/support/pictures.js');

const PNG = png(10, 10, () => [1, 2, 3, 255]);
const answering = (answer) => ({ get: sinon.stub().callsFake(async (url, options) => ({ status: 200, headers: {}, data: [].concat(await answer(url, options)) })) });
const dns = { lookup: (host, options, done) => (typeof options === 'function' ? options : done)(null, '93.184.216.34', 4) };
const soon = () => ({ until: performance.now() + 5000 });
const errorOf = async (promise) => { try { await promise; return null; } catch(error){ return error; } };

describe('icon worker: outside servers', () => {
    it('opens no connection to a private address, another port, another scheme or with a password', async () => {
        const axios = answering(() => PNG);
        const outside = new Outside({ axios, dns });
        for(const address of ['http://127.0.0.1/a.png', 'https://[::1]/a.png', 'http://169.254.169.254/latest', 'http://10.0.0.5/a.png', 'https://a.example:8443/a.png',
            'http://a.example:3306/a.png', 'file:///etc/passwd', 'ftp://a.example/a.png', 'https://user:word@a.example/a.png', 'not an address'])
            expect(await errorOf(outside.get(address, soon())), address).to.be.an('error');
        expect(axios.get.called).to.equal(false);
    });

    it('checks the address a name leads to, and every redirect', async () => {
        const axios = answering(() => PNG);
        const inside = { lookup: (host, options, done) => (typeof options === 'function' ? options : done)(null, '169.254.169.254', 4) };
        await new Outside({ axios, dns: inside }).get('https://a.example/a.png', soon());
        const options = axios.get.firstCall.args[1];
        expect((await new Promise(resolve => options.lookup('a.example', {}, resolve))).code).to.equal('RELAY_DENIED');
        expect(options.maxRedirects).to.equal(3);
        expect(options.proxy).to.equal(false);
        for(const href of ['http://127.0.0.1/', 'https://a.example:22/', 'file:///etc/passwd', 'http://192.168.1.1/']) expect(() => options.beforeRedirect({ href }), href).to.throw();
        expect(() => options.beforeRedirect({ href: 'http://b.example/a.png' })).not.to.throw();
    });

    it('fetches only the start of a large moving GIF, and more when its first picture is longer', async () => {
        const animation = Buffer.concat([gif(30, 30, [0]).subarray(0, -1), Buffer.alloc(8 * 1024 * 1024, 7)]);
        const pieces = function*(bytes){ for(let at = 0; at < bytes.length; at += 65536) yield bytes.subarray(at, at + 65536); };
        const axios = { get: sinon.stub().callsFake(async () => ({ status: 200, headers: {}, data: pieces(animation) })) };
        const { bytes } = await new Outside({ axios, dns }).get('https://a.example/a.gif', soon());
        expect(bytes.length).to.equal(GIF_START_BYTES);
        expect(axios.get.callCount).to.equal(1);

        const long = gif(1400, 1400, [1, 2]);
        expect(long.length).to.be.above(GIF_START_BYTES);
        const second = { get: sinon.stub().callsFake(async () => ({ status: 200, headers: {}, data: pieces(long) })) };
        expect((await new Outside({ axios: second, dns }).get('https://a.example/a.gif', soon())).bytes.length).to.equal(long.length);
        expect(second.get.callCount).to.equal(2);
    });

    it('refuses any other file above the limit, and a server that never ends', async () => {
        const endless = function*(){ yield PNG; for(;;) yield Buffer.alloc(65536); };
        const axios = { get: async () => ({ status: 200, headers: {}, data: endless() }) };
        expect((await errorOf(new Outside({ axios, dns }).get('https://a.example/a.png', soon()))).message).to.equal('body too large');
    });

    it('takes a file with a hash on the chain only when it is that file', async () => {
        const outside = new Outside({ axios: answering(() => PNG), dns });
        expect((await outside.get('https://a.example/a', { ...soon(), hash: sha256(PNG) })).bytes.equals(PNG)).to.equal(true);
        expect((await errorOf(outside.get('https://a.example/a', { ...soon(), hash: sha256('other') }))).message).to.equal('not the file the chain names');
    });

    it('never asks for more than a token\'s time allows', async () => {
        const axios = answering(() => PNG);
        expect(await errorOf(new Outside({ axios, dns }).get('https://a.example/a', { until: performance.now() - 1 }))).to.be.an('error');
        expect(axios.get.called).to.equal(false);
    });
});

describe('icon worker: from a description to a picture', () => {
    const tools = (files, more = {}) => ({ madeFrom: null, file: async ({ coin, index }) => files[`${coin}:${index}`],
        fetch: async (url) => { if(!(url in files)) throw new Error('HTTP 404'); return Buffer.from(files[url]); },
        make: async (bytes) => bytes.toString(), ...more });
    const doc = (value) => JSON.stringify(value);

    it('reads inscriptions, inline pictures, ipfs and arweave addresses', async () => {
        const inline = 'data:image/png;base64,' + Buffer.from('inline').toString('base64');
        const files = { 'https://a.example/x.json': doc({ name: 'X', image: inline }), 'https://arweave.net/abc': doc({ images: [{ type: 'icon', data: 'ipfs://Qm1' }] }),
            'https://ipfsc.crystalsuite.com/Qm1': 'from ipfs' };
        files['https://inscription-decoder.vercel.app/api/image?type=json&tx=' + 'a'.repeat(64)] = doc({ images: [{ type: 'icon', data: inline }] });
        expect((await findIcon('https://a.example/x.json', tools(files))).icon).to.equal('inline');
        expect((await findIcon('ar:abc', tools(files))).icon).to.equal('from ipfs');
        expect((await findIcon('ord:' + 'a'.repeat(64), tools(files))).icon).to.equal('inline');
    });

    it('says "no picture" only for an info file, never for some other answer', async () => {
        const find = (text) => findIcon('https://a.example/x.json', tools({ 'https://a.example/x.json': text }, { make: async () => { throw new Error('no picture'); } }));
        expect(await find(doc({ name: 'X' }))).to.have.property('none');
        expect(await find('\uFEFF' + doc({ Description: 'words' }))).to.have.property('none');
        for(const other of [doc({ message: 'Not Found' }), doc({ error: 'slow down' }), '{}', '[]', '{"name": "cut off', '<html>', ''])
            expect(await errorOf(find(other)), other).to.be.an('error');
    });

    it('finds the picture beside entries made to break it', async () => {
        const trap = { toString: 1, valueOf: 1 };
        const images = [null, 7, 'x', [], trap, { type: trap, name: trap, role: trap, size: trap, data: trap }, { type: 'icon', size: trap, name: trap, data: 'https://a.example/i.png' },
            { type: 'icon', size: '256x256', data: trap }, { type: 'icon', data: ['https://a.example/list.png'] }];
        const files = { 'https://a.example/x.json': doc({ name: trap, images, icon: trap, image: 5 }), 'https://a.example/i.png': 'icon' };
        expect((await findIcon('https://a.example/x.json', tools(files))).icon).to.equal('icon');
    });

    it('does not run in circles', async () => {
        let asked = 0;
        const fetch = async () => { asked++; return Buffer.from(doc({ name: 'X', image: 'https://a.example/x.json', image_large: 'https://a.example/y.json' })); };
        expect(await errorOf(findIcon('https://a.example/x.json', tools({}, { fetch })))).to.be.an('error');
        expect(asked).to.be.below(10);
    });

    it('tries six pictures at most', async () => {
        const images = Array.from({ length: 200 }, (_, n) => ({ type: 'icon', data: 'https://a.example/' + n }));
        let asked = 0;
        const fetch = async (url) => { if(url.endsWith('.json')) return Buffer.from(doc({ images })); asked++; throw new Error('HTTP 404'); };
        expect((await errorOf(findIcon('https://a.example/x.json', tools({}, { fetch })))).message).to.equal('HTTP 404');
        expect(asked).to.equal(6);
    });
});
