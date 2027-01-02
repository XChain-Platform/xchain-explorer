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
 * XChain Explorer - the link previews: what a page says and its picture
 *
 * page() answers with the tags of one page, card() with one JPEG. Both are asked by
 * robots, and anyone can pretend to be one. So every answer is remembered, equal
 * questions share one piece of work, each kind of work has a limit, and whatever goes
 * wrong ends in the general preview. An address nobody was given is compared with the
 * ones its page would get; only one of those is ever drawn.
 *
 ********************************************************************/

'use strict';

const path = require('path');
const { ADDRESS_BY_NUMBER_QUERY } = require('../db/share_sql.js');
const { CARD_NAME, parseSharePath, parseCardPath, cardHash, cardName, cardPath } = require('./paths.js');
const { Gate, MinuteCount } = require('./gate.js');
const { LIMITS, memory, Room, digest, ownText } = require('./memory.js');
const { Outside, OUTSIDE_NAME } = require('./outside.js');
const { PlainTokens } = require('./plain_tokens.js');
const { FileStore } = require('./store.js');
const { SharePage, SITE_IMAGE } = require('./page.js');

const PAGE_MS = 5000;               // a robot gives up soon after
const PAGE_OUTSIDE_MS = 2500;       // of it, for servers outside
const CARD_MS = 12000;
const CARD_OUTSIDE_MS = 9000;
const LATE_MS = 5000;               // a card's wait for a picture its page did not wait for
const REMEMBER_MS = 60 * 1000;
const UNFINISHED_MS = 5 * 1000;     // a page whose picture is still on its way
const SHORT_MS = 5 * 60 * 1000;     // a card without the picture it should have
const PICTURES_SHARE = 0.2;         // of the folder's limit, for pictures as fetched
const LOOKUPS_PER_CLIENT = 60;
const LOOKUPS_PER_MINUTE = 600;

const FACTS = {
    token:   () => require('./facts/token.js'),
    address: () => require('./facts/address.js'),
    action:  () => require('./facts/action.js'),
    tx:      () => require('./facts/tx.js')
};

// Answers with the work's result, or with null once the time is over. The work
// goes on, so the next question finds it done.
async function within(ms, work){
    let timer;
    try {
        return await Promise.race([work, new Promise((resolve) => { timer = setTimeout(resolve, ms, null); })]);
    } finally {
        clearTimeout(timer);
    }
}

class SharePreviews {
    constructor(host, settings, { axios, dns, log = null, drawCard = null, outside = null } = {}){
        Object.assign(this, { host, settings, log });
        this.drawCard  = drawCard || ((card) => require('./draw_card.js').drawCard(card));
        const pictures = Math.floor(settings.cacheBytes * PICTURES_SHARE);
        this.store     = new FileStore({ dir: path.join(settings.cacheDir, 'cards'), limit: settings.cacheBytes - pictures, names: CARD_NAME }, { log });
        this.outside   = outside || new Outside({ axios, dns, log,
            store: new FileStore({ dir: path.join(settings.cacheDir, 'pictures'), limit: pictures, names: OUTSIDE_NAME }, { log }) });
        this.plain     = new PlainTokens(settings.plainTokens, { log });
        this.html      = new SharePage(settings);
        this.pages     = memory(LIMITS.pages, { max: 5000, ttl: REMEMBER_MS });
        this.given     = memory(LIMITS.given, { ttl: 60 * 60 * 1000 });
        this.numbers   = memory(LIMITS.numbers, { max: 5000, ttl: REMEMBER_MS });
        this.short     = memory(LIMITS.short, { ttl: SHORT_MS });
        this.unusable  = memory(LIMITS.unusable, { max: 5000, ttl: 60 * 60 * 1000 });
        this.broken    = memory(LIMITS.broken, { max: 5000, ttl: SHORT_MS });
        this.asking    = new Map();
        this.recalling = new Map();
        this.drawings  = new Map();
        this.room      = new Room(LIMITS.drawings);
        this.reading   = new Gate({ atOnce: 12, queue: 100, waitMs: 1500 });
        this.drawing   = new Gate({ atOnce: 2, queue: 40, waitMs: 10000 });
        this.byClient  = new MinuteCount(LOOKUPS_PER_CLIENT);
        this.byAll     = new MinuteCount(LOOKUPS_PER_MINUTE);
    }

    warn(event, error){
        if(this.log) this.log.warn(event, { code: error && error.code, err: error && error.message });
    }

    // ------------------------------------------------------------- what a page says

    async facts({ coin, kind, id, number }, tools){
        const facts = FACTS[kind]();
        if(kind === 'token')
            return number ? facts.readByNumber(this.host, coin.code, number, tools) : facts.read(this.host, coin.code, id, tools);
        if(kind === 'address' && number){
            const rows = await this.host.db.doQuery({ coin: coin.code, data: {} }, ADDRESS_BY_NUMBER_QUERY, [number]);
            return rows && rows[0] ? facts.read(this.host, coin.code, String(rows[0].id)) : null;
        }
        return facts.read(this.host, coin.code, number || id);
    }

    // Where the card's pictures are: a token's own, or those of the token an action is about.
    async picturesOf(coin, card, tools){
        const none = { pictures: [], waiting: false };
        if(!card.pictureTick || await this.plain.has(coin.code, card.pictureTick)) return none;
        if(card.pictures) return card;
        try {
            return await FACTS.token().read(this.host, coin.code, String(card.pictureTick), tools) || none;
        } catch(error){
            this.warn('SHARE_TOKEN_PICTURE_FAILED', error);
            return none;
        }
    }

    load(picture, budget, until){
        return FACTS.token().loadPicture(this.host, picture, { outside: this.outside, budget, until });
    }

    // The first picture that can be had and really is one. One still on its way ends
    // the search, so that no small stand-in takes its place.
    async choose({ pictures, waiting, budget }, until){
        if(waiting || !this.settings.drawing) return { waiting };
        for(const picture of pictures){
            if(this.unusable.has(digest(picture.ref))) continue;
            const loaded = await this.load(picture, budget, until).catch(() => ({ bytes: null }));
            if(loaded.bytes) return { picture, loaded, waiting: false };
            if(loaded.waiting) return { waiting: true };
        }
        return { waiting: false };
    }

    async describe(asked, waitMs = PAGE_OUTSIDE_MS){
        const until = Date.now() + waitMs;
        const tools = { outside: this.outside, until };
        await this.host.observeCoinTip({ path: `/${asked.coin.code}/` });
        const card = await this.facts(asked, tools);
        if(!card) return null;
        const source = await this.picturesOf(asked.coin, card, tools);
        const { picture = null, loaded = null, waiting } = await this.choose(source, until);
        const entry = { asked, card, pictures: source.pictures, waiting };
        entry.name = this.nameOf(entry, picture && picture.ref);
        this.given.set(entry.name, entry);
        return { entry, picture, loaded };
    }

    nameOf({ card }, ref){
        return cardName({ coin: card.coin, kind: card.kind, number: card.number, hash: cardHash(card, ref) });
    }

    /**
     * The tags of the page a path names, or null for the general ones.
     *
     * @param {string} requestPath the path as it came, "/BTC/token/NAME"
     */
    async page(requestPath){
        const asked = parseSharePath(requestPath);
        if(!asked) return null;
        const key = `${asked.coin.code}/${asked.kind}/${asked.id}`;
        const known = this.pages.get(key);
        if(known) return known.tags;
        if(!this.asking.has(key))
            this.asking.set(key, this.tagsOf(asked, key).finally(() => this.asking.delete(key)));
        return within(PAGE_MS, this.asking.get(key));
    }

    async tagsOf(asked, key){
        try {
            const found = await this.reading.run(() => this.describe(asked));
            if(!found){
                this.pages.set(key, { tags: null });
                return null;
            }
            const { entry, picture, loaded } = found;
            const tags = { ...entry.card.tags,
                url: `${this.settings.origin}/${asked.coin.code}/${asked.kind}/${encodeURIComponent(asked.id)}`,
                image: this.settings.drawing ? this.settings.origin + this.pathOf(entry.name) : SITE_IMAGE };
            this.pages.set(key, { tags }, { ttl: entry.waiting ? UNFINISHED_MS : REMEMBER_MS });
            // The robot asks for the picture next, so its drawing starts now.
            if(this.settings.drawing) this.draw(entry.name, entry, picture, loaded).catch(() => {});
            return tags;
        } catch(error){
            this.warn('SHARE_PAGE_FAILED', error);
            return null;
        }
    }

    pathOf(name){
        const [, coin, kind, number, hash] = /^([A-Z]+)-([a-z]+)-(\d+)-([0-9a-f]+)\.jpg$/.exec(name);
        return cardPath({ coin, kind, number, hash });
    }

    // ------------------------------------------------------------------ its picture

    // A finished card: { bytes, short }, short for one that lacks its picture.
    async finished(name){
        const short = this.short.get(name);
        if(short) return { bytes: short, short: true };
        const kept = await this.store.find(name);
        return kept ? { bytes: kept.bytes, short: false } : null;
    }

    draw(name, entry, picture, loaded = null){
        if(!this.drawings.has(name))
            this.drawings.set(name, this.drawOnce(name, entry, picture, loaded).finally(() => {
                this.drawings.delete(name);
                this.room.free(name);
            }));
        return this.drawings.get(name);
    }

    async drawOnce(name, entry, picture, loaded){
        this.room.hold(name, [entry, loaded]);
        const done = await this.finished(name);
        if(done) return done;
        const late = entry.waiting && !picture ? await this.arrived(name, entry) : null;
        if(late){
            this.short.set(name, late.bytes);
            return { bytes: late.bytes, short: true };
        }
        const shown = loaded || (picture ? await this.load(picture, undefined, Date.now() + CARD_OUTSIDE_MS).catch(() => null) : null);
        this.room.hold(name, [entry, shown]);
        const drawn = await this.drawing.run(() => this.drawWith(entry.card, picture, shown)).catch((error) => {
            if(!/BUSY$/.test(error.code || '')){
                this.broken.set(name, true);
                this.warn('SHARE_DRAW_FAILED', error);
            }
            throw error;
        });
        // Its best picture is missing: the page gets another address once it is there.
        const missing = entry.waiting || (entry.pictures.length > 0 && (!drawn.withPicture || picture !== entry.pictures[0]));
        if(missing) this.short.set(name, drawn.bytes);
        else await this.store.put(name, drawn.bytes);
        return { bytes: drawn.bytes, short: missing };
    }

    // The card as it is once its picture has come, drawn under its new address. An app
    // that asked for the page too early and keeps what it gets sees the picture as well.
    async arrived(name, { asked }){
        const found = await this.reading.run(() => this.describe(asked, LATE_MS)).catch(() => null);
        if(!found || found.entry.waiting || found.entry.name === name) return null;
        return this.draw(found.entry.name, found.entry, found.picture, found.loaded);
    }

    async drawWith(card, picture, shown){
        const { pictures, tags, budget, pictureTick, waiting, ...drawable } = card;
        if(shown && shown.bytes){
            try {
                const drawn = await this.drawCard({ ...drawable, picture: shown.bytes, pictureType: shown.type });
                if(drawn.picture === undefined || drawn.picture === 'drawn') return { bytes: drawn.bytes, withPicture: true };
                this.unusable.set(digest(picture.ref), true);
                return { bytes: drawn.bytes, withPicture: false };
            } catch(error){
                if(error.code === 'SHARE_DRAW_BUSY') throw error;
                this.unusable.set(digest(picture.ref), true);
                this.warn('SHARE_PICTURE_UNUSABLE', error);
            }
        }
        return { bytes: (await this.drawCard({ ...drawable, picture: null, pictureType: null })).bytes, withPicture: false };
    }

    // The page behind a number, read at most once a minute however many hashes are tried.
    // Only its card's name is remembered: the card itself is in this.given, or read again.
    async recall(asked, client){
        // Every waiting transaction has this number, so it names none of them.
        if(asked.kind === 'tx' && asked.number === '0') return null;
        const key = `${asked.coin.code}/${asked.kind}/${asked.number}`;
        const name = this.numbers.get(key);
        if(name === null) return null;
        const known = name && this.given.get(name);
        if(known) return known;
        if(!this.recalling.has(key)){
            if(!this.byClient.allow(client) || !this.byAll.allow('all')) return null;
            this.recalling.set(key, this.lookUp(asked, key).finally(() => this.recalling.delete(key)));
        }
        return this.recalling.get(key);
    }

    async lookUp(asked, key){
        const start = performance.now();
        try {
            const found = await this.reading.run(() => this.describe(asked));
            this.numbers.set(key, found ? found.entry.name : null, { start });
            return found && found.entry;
        } catch(error){
            this.warn('SHARE_LOOKUP_FAILED', error);
            return null;
        }
    }

    /**
     * One card by the path of its address.
     *
     * @param {string} requestPath "/BTC/token-26248-0123456789ab.jpg"
     * @param {string} client who asks, for the limit on unknown addresses
     * @returns {Promise<{bytes: Buffer, short: boolean}|{moved: string}|null>} moved: the
     *          address the card has now; null for the general picture
     */
    async card(requestPath, client){
        const asked = parseCardPath(ownText(requestPath));
        if(!asked || !this.settings.drawing) return null;
        try {
            return await within(CARD_MS, this.cardOf(asked, client));
        } catch(error){
            this.warn('SHARE_CARD_FAILED', error);
            return null;
        }
    }

    async cardOf(asked, client){
        const name = cardName({ ...asked, coin: asked.coin.code });
        const done = await this.finished(name);
        if(done) return done;
        if(this.broken.has(name)) return null;
        const entry = this.given.get(name) || await this.recall(asked, client);
        if(!entry) return null;
        const picture = [null, ...entry.pictures].find(one => this.nameOf(entry, one && one.ref) === name);
        if(picture === undefined) return { moved: this.pathOf(entry.name) };
        return this.draw(name, entry, picture);
    }
}

module.exports = { SharePreviews };
