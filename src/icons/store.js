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
 * XChain Explorer - the icon folder as the worker writes it
 *
 * Only the worker writes here. Every file is written beside its place and then
 * renamed, so nobody ever reads half a file. What the worker remembers about each
 * token is kept in the folder ".state", which is neither served nor copied.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const fsp = require('fs').promises;
const path = require('path');
const { pictureFile, indexText, readIndex, PICTURE_FILE, MARK, LARGE, SMALL, INDEX } = require('./names.js');

const STATE = '.state';
const FETCHES = path.join(STATE, 'fetches.json');

// Only a file that is not there is no file. Any other failure is an error.
async function readIfThere(file){
    try { return await fsp.readFile(file, 'utf8'); } catch(error){ if(error.code === 'ENOENT') return null; throw error; }
}

function tokensOf(doc){
    if(!doc || !Array.isArray(doc.tokens)) throw new Error('not the notes of the icon worker');
    return new Map(doc.tokens);
}

class IconStore {
    constructor(dir, { log = null } = {}){
        Object.assign(this, { dir, log, published: new Map() });
        this.fetches = { load: () => this.loadFetches(), save: (count) => this.write(FETCHES, JSON.stringify({ v: 1, ...count })) };
    }

    async open(){
        await fsp.mkdir(path.join(this.dir, STATE), { recursive: true });
        // A draft an interrupted run left behind is of no use.
        for(const name of await fsp.readdir(path.join(this.dir, STATE)))
            if(name.endsWith('.part')) await fsp.unlink(path.join(this.dir, STATE, name));
    }

    async write(file, bytes){
        const draft = path.join(this.dir, STATE, `${process.pid}-${crypto.randomUUID()}.part`);
        const target = path.join(this.dir, file);
        const handle = await fsp.open(draft, 'wx', 0o644);
        try {
            await handle.writeFile(bytes);
            await handle.sync();
        } finally {
            await handle.close();
        }
        await fsp.mkdir(path.dirname(target), { recursive: true });
        await fsp.rename(draft, target);
    }

    stateFile(place){
        return path.join(STATE, `${place.replace('/', '-')}.json`);
    }

    /**
     * What is known about the tokens of one place.
     *
     * @returns {Promise<Map<string, object>>} by the token's name
     */
    async load(place){
        // An index that cannot be read must not pass for "no icons": the next sweep would take them away.
        const index = await readIfThere(path.join(this.dir, place, INDEX));
        this.published.set(place, index);
        try {
            const text = await readIfThere(path.join(this.dir, this.stateFile(place)));
            if(text !== null) return tokensOf(JSON.parse(text));
        } catch(error){
            if(this.log) this.log.error('ICON_STATE_UNREADABLE', { place, err: error.message });
        }
        // Without the notes the icons themselves are still good; each is looked at again.
        if(!index) return new Map();
        return new Map([...readIndex(index)].filter(([, mark]) => MARK.test(mark)).map(([tick, mark]) => [tick, { mark }]));
    }

    // The requests of the last hour, see hour_budget.js. Throws when they are missing or unreadable.
    async loadFetches(){
        const { v, at, ahead } = JSON.parse(await fsp.readFile(path.join(this.dir, FETCHES), 'utf8')) || {};
        if(v !== 1 || !Array.isArray(at) || !at.every(Number.isFinite) || !Number.isInteger(ahead) || ahead < 0 || ahead > 1000) throw new Error('not a count of requests');
        return { at, ahead };
    }

    async save(place, tokens){
        await this.write(this.stateFile(place), JSON.stringify({ v: 1, tokens: [...tokens] }));
        const shown = [...tokens].filter(([, token]) => token.mark || token.plain).map(([tick, token]) => [tick, token.plain ? '' : token.mark]);
        const index = indexText(shown.sort(([a], [b]) => a < b ? -1 : 1));
        if(index === this.published.get(place)) return;
        // Last of all, so the index never names a picture that is not there yet.
        await this.write(path.join(place, INDEX), index);
        this.published.set(place, index);
    }

    async putIcon(place, tick, mark, { large, small }){
        await this.write(pictureFile(place, tick, mark, LARGE), large);
        await this.write(pictureFile(place, tick, mark, SMALL), small);
    }

    /** Take away every picture no token has any more. Runs after the index is written. */
    async sweep(place, tokens){
        const wanted = new Set();
        for(const [tick, token] of tokens)
            if(token.mark && !token.plain) for(const side of [LARGE, SMALL]) wanted.add(path.basename(pictureFile(place, tick, token.mark, side)));
        let gone = 0;
        for(const folder of (await fsp.readdir(path.join(this.dir, place)).catch(() => [])).filter(name => /^[0-9a-f]{2}$/.test(name))){
            for(const name of await fsp.readdir(path.join(this.dir, place, folder))){
                if(!PICTURE_FILE.test(name) || wanted.has(name)) continue;
                await fsp.unlink(path.join(this.dir, place, folder, name));
                gone++;
            }
        }
        return gone;
    }
}

module.exports = { IconStore };
