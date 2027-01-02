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
 * XChain Explorer - token icons
 *
 * GET /icon/{BASE}/{network}/{tick}.png: the icon of a token, or the default logo.
 * Always a picture with status 200, never a redirect, so a list of a hundred tokens
 * asks a hundred questions at most and not two hundred.
 *
 *   ?v={mark}  the very picture with this mark, which may be kept for a year
 *   ?s=64      the small size for lists
 *   ?t={tick}  the name, for one with a slash in it, which many web servers refuse in a path
 *
 * GET /icon/{BASE}/{network}/index.json: which token has which mark, for pages.
 *
 ********************************************************************/

'use strict';

const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');
const { getLogger } = require('../../observability');
const { iconSettings } = require('../../icons/settings.js');
const { IconShelf } = require('../../icons/shelf.js');
const { LARGE, SMALL } = require('../../icons/names.js');

const log = getLogger();
const gzip = promisify(zlib.gzip);

const SHIPPED = path.join(__dirname, '..', '..', 'content', 'icons');
const LONG  = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=300';
const INDEX_PATH = /^\/([^/]+)\/([^/]+)\/index\.json$/;
const ICON_PATH  = /^\/([^/]+)\/([^/]+)\/([^/]+)\.png$/;

let configEnv = null;

function useHostBindings(host){
    configEnv = host.configEnv;
}

// A path that leads out of the folder is refused before any file is looked at.
function leadsOut(words){
    let depth = 0;
    for(const part of words.split('/').filter(part => part && part !== '.')){
        depth += part === '..' ? -1 : 1;
        if(depth < 0) return true;
    }
    return depth === 0;
}

const word = (value) => typeof value === 'string' ? value : '';

// Send one file; when it is gone, as while a copy is being renewed, the caller goes on.
function sendPicture(res, { root, file }, cache){
    return new Promise((resolve) => {
        res.set('Cache-Control', cache);
        res.sendFile(file, { root, cacheControl: false, dotfiles: 'deny' }, (error) => {
            if(error && !res.headersSent) return resolve(false);
            resolve(true);
        });
    });
}

class IconRoutes {

    iconShelf(){
        if(!this.icons){
            const { dir } = iconSettings(configEnv());
            this.icons = { shelf: new IconShelf({ dir, shipped: SHIPPED }, { log }), packed: new Map() };
        }
        return this.icons;
    }

    async processIconRequest(req, res){
        // The raw path is still encoded, and one that cannot be decoded names no token.
        const raw = String(req.path).replace(/^\/icon(?=\/|$)/, '');
        let words;
        try { words = decodeURIComponent(raw); } catch(_){ return this.sendDefaultIcon(res); }
        if(leadsOut(words)) return res.status(403).json({ error: 'Access denied', code: 'PATH_DENIED' });
        const index = INDEX_PATH.exec(raw);
        if(index) return this.sendIconIndex(req, res, index[1], index[2]);
        const match = ICON_PATH.exec(raw);
        if(!match) return this.sendDefaultIcon(res);
        const query = req.query || {};
        const tick = word(query.t) || decodeURIComponent(match[3]);
        const side = query.s === String(SMALL) ? SMALL : LARGE;
        const found = await this.iconShelf().shelf.find(match[1], match[2], tick, side, word(query.v));
        if(found && await sendPicture(res, found, found.asked ? LONG : SHORT)) return res;
        return this.sendDefaultIcon(res);
    }

    async sendDefaultIcon(res){
        if(await sendPicture(res, { root: SHIPPED, file: 'default.png' }, SHORT)) return res;
        return res.status(404).json({ error: 'Icon not found', code: 'ICON_NOT_FOUND' });
    }

    async sendIconIndex(req, res, base, network){
        const { shelf, packed } = this.iconShelf();
        const text = await shelf.index(base, network);
        if(!text) return res.status(404).json({ error: 'Icon not found', code: 'ICON_NOT_FOUND' });
        const place = `${base}/${network}`;
        // Packed once for each version of the index, not once for each visitor.
        if(packed.get(place)?.text !== text) packed.set(place, { text, bytes: gzip(text) });
        res.vary('Accept-Encoding');
        res.set('Cache-Control', 'public, max-age=120').type('application/json');
        if(!/\bgzip\b/.test(String((req.headers && req.headers['accept-encoding']) || ''))) return res.send(text);
        return res.set('Content-Encoding', 'gzip').send(await packed.get(place).bytes);
    }
}

module.exports = { methods: IconRoutes.prototype, useHostBindings };
