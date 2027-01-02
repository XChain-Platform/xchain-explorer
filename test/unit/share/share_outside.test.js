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
 * XChain Explorer - tests for fetching from outside servers
 *
 ********************************************************************/

'use strict';

const http = require('http');
const { expect } = require('chai');
const axios = require('axios');
const dns = require('dns');
const { Outside, GIF_START_BYTES } = require('../../../src/share/outside.js');
const { httpFetchStart } = require('../../../src/icons/downloader/fetch.js');
const { countersOn, itAlsoMeasures } = require('../../helpers/coverage_counters.js');
const { PNG, GIF } = require('./support/stand_ins.js');

const soon = (ms = 1000) => ({ until: Date.now() + ms, freshMs: 60000 });
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// A stand-in axios whose body comes in pieces.
function answering(pieces, { headers = {}, calls = [] } = {}){
    return { calls, async get(url, options){
        calls.push({ url, options });
        const list = typeof pieces === 'function' ? pieces(url, options) : pieces;
        return { status: 200, headers, data: (async function*(){ yield* list; })() };
    } };
}

const outsideWith = (client, more) => new Outside({ axios: client, dns, ...more });

describe('share: outside servers', () => {
    it('opens no connection to anything but https on port 443 by name', async () => {
        const client = answering([PNG]);
        const outside = outsideWith(client);
        for(const address of ['http://a.example/x.png', 'https://a.example:8443/x.png', 'https://a.example:80/x.png', 'https://127.0.0.1/x.png', 'https://[::1]/x.png',
            'https://169.254.169.254/x', 'https://u:p@a.example/x.png', 'file:///etc/passwd', 'not an address'])
            expect(await outside.get(address, soon()), address).to.deep.equal({ bytes: null, waiting: false });
        expect(client.calls).to.have.length(0);
    });

    it('checks every redirect and follows three at most', async () => {
        const client = answering([PNG]);
        await outsideWith(client).get('https://a.example/x.png', soon());
        const { options } = client.calls[0];
        expect(options.maxRedirects).to.equal(3);
        for(const href of ['http://a.example/', 'https://127.0.0.1/', 'https://a.example:22/', 'https://a.example:80/', 'https://10.0.0.1/'])
            expect(() => options.beforeRedirect({ href }), href).to.throw();
        expect(() => options.beforeRedirect({ href: 'https://b.example/x' })).not.to.throw();
        const refused = await new Promise(resolve => options.lookup('localhost', {}, resolve));
        expect(refused).to.be.an('error');
    });

    it('reads the start of a large moving picture and refuses other large files', async () => {
        const piece = Buffer.alloc(100000, 7);
        let sent = 0;
        const endless = (start) => function*(){ yield start; for(;;){ sent += piece.length; yield piece; } };
        const gif = await outsideWith(answering(() => endless(GIF(1000))())).get('https://a.example/x.gif', soon());
        expect(gif.bytes.length).to.equal(GIF_START_BYTES);
        expect(sent).to.be.at.most(GIF_START_BYTES + piece.length);
        expect(await outsideWith(answering(() => endless(PNG)())).get('https://a.example/x.png', soon())).to.deep.equal({ bytes: null, waiting: false });
    });
});

describe('share: outside servers', () => {
    it('asks arweave.net for the raw file first and then for the plain address', async () => {
        const id = 'rFj21xzMl8Am66iXHMQGJgkVZdo7xukECSdWhdg5Ckc';
        const calls = [];
        const client = { async get(url, options){
            calls.push(url);
            expect(options.headers).to.include({ Accept: '*/*' });
            expect(options.headers.Range).to.match(/^bytes=0-\d+$/);
            if(url.includes('/raw/')) throw Object.assign(new Error('no'), { response: { status: 404 } });
            return { status: 200, headers: {}, data: [PNG] };
        } };
        expect((await outsideWith(client).get('https://arweave.net/' + id, soon())).bytes.equals(PNG)).to.equal(true);
        expect(calls).to.deep.equal(['https://arweave.net/raw/' + id, 'https://arweave.net/' + id]);
    });

    itAlsoMeasures('does not wait for a slow server, and has its answer the next time', async () => {
        const calls = [];
        const client = { async get(url){ calls.push(url); await sleep(80); return { status: 200, headers: {}, data: [PNG] }; } };
        const outside = outsideWith(client);
        const started = Date.now();
        expect(await outside.get('https://a.example/x.png', soon(20))).to.deep.equal({ bytes: null, waiting: true });
        if(!countersOn) expect(Date.now() - started).to.be.below(70);
        await sleep(100);
        expect((await outside.get('https://a.example/x.png', soon(20))).bytes.equals(PNG)).to.equal(true);
        expect(calls).to.have.length(1);
    });

    it('asks a failing server once, and one server for three things at most', async () => {
        let count = 0;
        const failing = outsideWith({ async get(){ count++; throw new Error('down'); } });
        for(let n = 0; n < 5; n++) expect((await failing.get('https://a.example/x.png', soon())).bytes).to.equal(null);
        expect(count).to.equal(1);
        let open = 0;
        const hanging = outsideWith({ get: () => { open++; return new Promise(() => {}); } });
        await Promise.all(Array.from({ length: 10 }, (_, n) => hanging.get('https://slow.example/' + n, soon(20))));
        expect(open).to.equal(3);
    });

    it('lets six requests wait for outside servers and no more', async () => {
        const outside = outsideWith({ get: () => new Promise(() => {}) });
        const started = Date.now();
        const times = await Promise.all(Array.from({ length: 12 }, async (_, n) => {
            await outside.get('https://h' + n + '.example/', soon(60));
            return Date.now() - started;
        }));
        expect(times.filter(ms => ms > 45)).to.have.length(6);
    });
});

describe('share: outside servers', () => {
    describe('over a real connection', () => {
        let server, base;
        const fetchStart = (path, { maxBytes = 50000, ms = 300, enough = () => null } = {}) => httpFetchStart(
            { cfg: { fetchTimeoutMs: ms, fetchDeadlineMs: ms, maxBytes }, rejectPrivateLiteral: () => {}, enough }, base + path, { axios, SAFE_LOOKUP: dns.lookup });
        before((done) => {
            server = http.createServer((req, res) => {
                if(req.url === '/drip'){ res.write(PNG); const timer = setInterval(() => res.write('x'), 20); return res.on('close', () => clearInterval(timer)); }
                if(req.url === '/silent') return;
                if(req.url === '/short'){ res.writeHead(206, { 'Content-Range': 'bytes 0-47/999999' }); return res.end(PNG); }
                if(req.url === '/endless'){ const more = () => { while(!res.destroyed && res.write(Buffer.alloc(16384))); }; res.on('drain', more); return more(); }
                res.end(PNG);
            }).listen(0, '127.0.0.1', () => { base = 'http://127.0.0.1:' + server.address().port; done(); });
        });
        after((done) => { server.closeAllConnections(); server.close(done); });

        it('ends a body that never ends, by size or by time', async () => {
            const refusal = (path) => fetchStart(path).then(() => 'no refusal', error => error.message);
            expect(await refusal('/endless')).to.equal('body too large');
            expect(await refusal('/drip')).to.equal('fetch deadline exceeded');
            expect(await refusal('/silent')).to.match(/deadline|ECONNABORTED/);
            expect(await refusal('/short')).to.equal('body too large');
        });

        it('stops where enough was read', async () => {
            expect((await fetchStart('/endless', { enough: () => 20000 })).length).to.equal(20000);
            expect((await fetchStart('/')).equals(PNG)).to.equal(true);
        });
    });
});
