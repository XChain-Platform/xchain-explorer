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
 * XChain Explorer - the icon folder as the explorer reads it
 *
 * Answers which icon a token has and where its file is. The index is looked at
 * again every few seconds, so icons the worker or the sync job brings show up by
 * themselves. Icons that ship with the explorer stand behind it.
 *
 ********************************************************************/

'use strict';

const fsp = require('fs').promises;
const path = require('path');
const { placeOf, pictureFile, markOf, indexText, readIndex, MARK, LARGE, INDEX } = require('./names.js');

const RECHECK_MS = 5000;
const MAX_INDEX_BYTES = 32 * 1024 * 1024;

class IconShelf {
    constructor({ dir, shipped }, { fs = fsp, now = Date.now, log = null } = {}){
        Object.assign(this, { dir, shipped, fs, now, log, places: new Map() });
    }

    // The icons that ship with the explorer, by the exact name of the token.
    async shippedIcons(place){
        const icons = new Map();
        const names = await this.fs.readdir(path.join(this.shipped, place)).catch(() => []);
        for(const name of names.filter(file => file.endsWith('.png'))){
            const file = path.join(place, name);
            icons.set(name.slice(0, -4), { mark: markOf(await this.fs.readFile(path.join(this.shipped, file))), file });
        }
        return icons;
    }

    async readPlace(place, known){
        const file = path.join(this.dir, place, INDEX);
        let stamp = 'none';
        try {
            const stat = await this.fs.stat(file);
            stamp = `${stat.ino}:${stat.size}:${stat.mtimeMs}`;
            if(known.stamp === stamp) return;
            if(stat.size > MAX_INDEX_BYTES) throw new Error('index too long');
            known.marks = readIndex(await this.fs.readFile(file, 'utf8'));
        } catch(error){
            // Without a folder there are no icons yet; an unreadable index leaves the last good one in force.
            if(error.code === 'ENOENT') known.marks = new Map();
            else if(this.log) this.log.warn('ICON_INDEX_UNREADABLE', { place, err: error.message });
            if(error.code !== 'ENOENT' || known.stamp === stamp) return;
        }
        known.stamp = stamp;
        const shown = new Map([...known.shipped].map(([tick, { mark }]) => [tick, mark]));
        for(const [tick, mark] of known.marks) shown.set(tick, mark);
        known.shown = shown;
        known.text = indexText(shown);
    }

    // What is known about one place; questions at the same time share one look.
    async look(base, network){
        const place = placeOf(base, network);
        if(!place) return null;
        let known = this.places.get(place);
        if(!known) this.places.set(place, known = { place, checkedAt: -Infinity, stamp: null, marks: new Map(), shipped: new Map(), shown: new Map(), text: '' });
        if(this.now() - known.checkedAt >= RECHECK_MS){
            known.checkedAt = this.now();
            known.looking = (async () => {
                if(known.stamp === null) known.shipped = await this.shippedIcons(place);
                await this.readPlace(place, known);
            })();
        }
        await known.looking;
        return known;
    }

    /** The index a page reads, or null for an unknown place. */
    async index(base, network){
        const known = await this.look(base, network);
        return known && known.text;
    }

    /**
     * Where the icon of a token is.
     *
     * @param {string} mark the mark an address asks for, or nothing
     * @returns {Promise<{root: string, file: string, mark: string, asked: boolean}|null>} asked:
     *          these are the very bytes the mark names, so the address never changes its answer
     */
    async find(base, network, tick, side = LARGE, mark = ''){
        const known = await this.look(base, network);
        if(!known) return null;
        const own = known.marks.get(tick);
        // The owner took the icon out, or the token is on the list: an older address ends too.
        if(own === '') return null;
        const wanted = MARK.test(mark) ? mark : '';
        if(own) return { root: this.dir, file: pictureFile(known.place, tick, own, side), mark: own, asked: wanted === own };
        const shipped = known.shipped.get(tick);
        return shipped ? { root: this.shipped, file: shipped.file, mark: shipped.mark, asked: wanted === shipped.mark } : null;
    }
}

module.exports = { IconShelf };
