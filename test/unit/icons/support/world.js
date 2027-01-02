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
 * XChain Explorer - a small world for the icon worker tests
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const axios = require('axios');
const photon = require('@silvia-odwyer/photon-node');
const { Outside } = require('../../../../src/icons/outside.js');
const { IconDrawer } = require('../../../../src/icons/draw.js');
const { IconStore } = require('../../../../src/icons/store.js');
const { IconWorker } = require('../../../../src/icons/worker.js');
const { pictureFile, readIndex } = require('../../../../src/icons/names.js');
const { resolveDescriptionToSource } = require('../../../../src/icons/resolver.js');

const HOUR = 60 * 60 * 1000;
const tempFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'xchain-icons-'));

/** The pixels of a PNG the worker wrote. */
function readPng(bytes){
    const image = photon.PhotonImage.new_from_byteslice(bytes);
    const picture = { width: image.get_width(), height: image.get_height(), data: Buffer.from(image.get_raw_pixels()) };
    image.free();
    picture.at = (x, y) => [...picture.data.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 4)];
    return picture;
}

/** A web server for the outside world: files by path, each bytes, a status or a function. */
async function outsideWorld(files = {}){
    const asked = [];
    const server = http.createServer((req, res) => {
        asked.push(req.url);
        const file = files[req.url];
        if(typeof file === 'function') return file(req, res);
        if(typeof file === 'number' || file === undefined) return res.writeHead(file || 404).end();
        return res.writeHead(200).end(Buffer.isBuffer(file) || typeof file === 'string' ? file : JSON.stringify(file));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    return { files, asked, url: (name) => `http://127.0.0.1:${port}${name}`,
        close: () => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); } };
}

/** A blockchain held in a Map of names and descriptions, with files by "COIN:index". */
function standInChain(tokens, { files = {}, coin = 'BTC', network = 'mainnet' } = {}){
    return { tokens_: tokens, files,
        places: () => [{ coin, base: coin.replace(/^[TR](?=BTC|LTC|DOGE)/, ''), network }],
        async *tokens(){
            yield { seen: tokens.size, tokens: [...tokens].filter(([, words]) => resolveDescriptionToSource(words)).map(([tick, description]) => ({ tick, description })) };
        },
        descriptions: async (_, ticks) => new Map(ticks.filter(tick => tokens.has(tick)).map(tick => [tick, tokens.get(tick)])),
        async file(from, source){
            const bytes = files[`${source.coin || from}:${source.index}`];
            if(!bytes) throw new Error('no readable file');
            return bytes;
        } };
}

/** A worker over these parts, with a clock the test moves. */
async function workerOver(chain, { dir = null, plain = [], limits = {}, drawer = new IconDrawer(), outside = null } = {}){
    const clock = { now: Date.UTC(2027, 0, 1) };
    const store = new IconStore(dir || tempFolder());
    await store.open();
    // A new folder starts with a count of nothing, unless a test hands over a folder of its own.
    if(!dir) await store.fetches.save({ at: [], ahead: 0 });
    const worker = new IconWorker({ chain, drawer, store,
        // The outside world of a test is this very machine, which the real gate refuses.
        outside: outside || new Outside({ axios, lookup: undefined, rejectAddress: () => {} }, { fetchMs: 2000 }),
        plain: { has: async (coin, tick) => plain.includes(tick) || plain.includes(`${coin}/${tick}`) }
        // Every address is asked again after exactly one hour, unless a test is about the spread.
    }, { now: () => clock.now, limits: { placeInHour: () => 1, ...limits } });
    return { worker, dir: store.dir, store, clock, plain, token: (tick, coin = 'BTC') => worker.places.get(coin).tokens.get(tick),
        later: async (ms) => { clock.now += ms; return worker.round(); } };
}

/** The world and the workers of one describe block, made before and ended after each test. */
function iconWorld(){
    const at = { made: [] };
    beforeEach(async () => { at.world = await outsideWorld(); });
    afterEach(async () => { await Promise.all(at.made.map(worker => worker.stop())); at.made = []; await at.world.close(); });
    at.start = async (chain, options) => { const setup = await workerOver(chain, options); at.made.push(setup.worker); return setup; };
    at.marks = ({ dir }) => readIndex(fs.readFileSync(path.join(dir, 'BTC/mainnet/index.json'), 'utf8'));
    at.iconOf = (setup, tick, side) => readPng(fs.readFileSync(path.join(setup.dir, pictureFile('BTC/mainnet', tick, at.marks(setup).get(tick), side))));
    return at;
}

/** Every file below a folder, by its relative path. */
function filesBelow(dir, below = ''){
    return fs.readdirSync(path.join(dir, below), { withFileTypes: true }).flatMap(entry =>
        entry.isDirectory() ? filesBelow(dir, path.join(below, entry.name)) : [path.join(below, entry.name)]).sort();
}

module.exports = { HOUR, tempFolder, readPng, outsideWorld, standInChain, workerOver, iconWorld, filesBelow };
