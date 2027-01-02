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
 * XChain Explorer - the built page with a page's own preview tags
 *
 * Takes the index.html the web servers hand to everybody and puts the tags of
 * one page in the place of the general ones. A build without tags gets them too,
 * so an older release works as well.
 *
 ********************************************************************/

'use strict';

const fsp = require('fs').promises;
const { escapeHtml } = require('./text.js');

const SITE_IMAGE = 'https://xchain.io/og/site/explorer.jpg';
const GENERAL = Object.freeze({
    title: 'XChain Explorer',
    description: 'Explore tokens, actions, addresses and blocks on Bitcoin, Litecoin and Dogecoin.',
    alt: 'XChain Explorer',
    image: SITE_IMAGE
});
const PREVIEW_TAG = /[ \t]*<(?:title\b[^>]*>[^<]*<\/title>|meta\b[^>]*\b(?:name="(?:description|twitter:[^"]*)"|property="og:[^"]*")[^>]*>|link\b[^>]*\brel="canonical"[^>]*>)[ \t]*\r?\n?/gi;
// One look at the file in this time at most, however many robots ask.
const RECHECK_MS = 1000;
const MAX_INDEX_BYTES = 1024 * 1024;

function tagLines(tags){
    const meta = (attribute, name, value) => `    <meta ${attribute}="${name}" content="${escapeHtml(value)}" />`;
    const og = (name, value) => meta('property', 'og:' + name, value);
    const x = (name, value) => meta('name', 'twitter:' + name, value);
    return [
        `    <title>${escapeHtml(tags.title)}</title>`,
        meta('name', 'description', tags.description),
        og('type', 'website'),
        og('site_name', 'XChain'),
        og('locale', 'en_US'),
        og('title', tags.title),
        og('description', tags.description),
        ...(tags.url ? [og('url', tags.url)] : []),
        og('image', tags.image),
        og('image:type', 'image/jpeg'),
        og('image:width', '1200'),
        og('image:height', '630'),
        og('image:alt', tags.alt),
        x('card', 'summary_large_image'),
        x('site', '@xchain_io'),
        x('title', tags.title),
        x('description', tags.description),
        x('image', tags.image),
        x('image:alt', tags.alt)
    ].join('\n') + '\n';
}

/**
 * Cut a built page where its tags belong.
 *
 * @returns {{before: string, after: string}|null} null for a file without a head
 */
function splitPage(html){
    const head = /<head\b[^>]*>/i.exec(html);
    const end = html.search(/<\/head\s*>/i);
    if(!head || end < head.index) return null;
    const open = head.index + head[0].length;
    const inside = html.slice(open, end);
    const first = inside.search(PREVIEW_TAG);
    const at = first < 0 ? inside.length : first;
    return {
        before: html.slice(0, open) + inside.slice(0, at),
        after: inside.slice(at).replace(PREVIEW_TAG, '') + html.slice(end)
    };
}

// For a server without the built page: the tags, and a way on for a reader.
function smallPage(tags, origin){
    return '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n' + tagLines(tags) +
        '  </head>\n  <body>\n    <p><a href="' + escapeHtml(tags.url || origin) + '">' + escapeHtml(tags.title) +
        '</a></p>\n  </body>\n</html>\n';
}

class SharePage {
    constructor({ indexFile, origin }, { fs = fsp, now = Date.now } = {}){
        Object.assign(this, { indexFile, origin, fs, now });
        this.parts = null;
        this.stamp = null;
        this.checkedAt = -Infinity;
        this.checking = null;
    }

    // Read the file again when it, or the release its link leads to, has changed.
    async refresh(){
        try {
            const stat = await this.fs.stat(this.indexFile);
            const stamp = [stat.dev, stat.ino, stat.size, stat.mtimeMs].join(':');
            if(stamp === this.stamp) return;
            if(!stat.isFile() || stat.size > MAX_INDEX_BYTES) throw new Error('share: not a page');
            this.parts = splitPage(await this.fs.readFile(this.indexFile, 'utf8'));
            this.stamp = stamp;
        } catch(_){
            this.parts = null;
            this.stamp = null;
        } finally {
            this.checkedAt = this.now();
        }
    }

    async current(){
        if(this.now() - this.checkedAt >= RECHECK_MS){
            if(!this.checking) this.checking = this.refresh().finally(() => { this.checking = null; });
            await this.checking;
        }
        return this.parts;
    }

    /**
     * The page with these tags; the general ones when there are none.
     *
     * @param {{title, description, alt, image, url}|null} tags
     */
    async render(tags){
        const shown = tags || GENERAL;
        const parts = await this.current();
        return parts ? parts.before + tagLines(shown) + parts.after : smallPage(shown, this.origin);
    }
}

module.exports = { SharePage, splitPage, SITE_IMAGE, GENERAL };
