/*********************************************************************
 *
 * Copyright © 2025–2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 *********************************************************************/

import {
    limitTisLists, MAX_CATEGORIES, MAX_FILES, MAX_LEGACY_DESCRIPTION_CHARS,
    MAX_MEDIA, markTisListTruncated, textValue, tisEntries, TRUNCATED_TIS_LISTS,
} from './tisFields.js';

export function isLegacyTis(o){
    const keys = [
        'asset', 'token', 'icon', 'image', 'image_large', 'image_large_hd',
        'image_title', 'pgpsig', 'category', 'subcategory', 'category_custom',
        'website_alternate1', 'website_alternate2'
    ];
    if(typeof o !== 'object' || o === null)
        return false;
    if(typeof o.audio === 'string' || typeof o.video === 'string')
        return true;
    return Object.keys(o).some((key) => keys.includes(key) || /^(contact_|website_social_)/.test(key));
}

// A line break, or the end of a block that starts a new line after it.
const BREAK_TAG = /<(?:\/?br|\/(?:p|div|li|h[1-6]))(?:[\s/](?:"[^"<]*"|'[^'<]*'|[^<>"'])*)?>/gi;

// Keeps at most one empty line in a row; a line of spaces counts as empty.
function tidyLines(text){
    return text.replace(/\n(?:[^\S\n]*\n){2,}/g, '\n\n').trim();
}

// Turns HTML into plain text. The line breaks are made before the markup goes,
// so that both ways of removing it keep the same lines.
export function stripHtml(html){
    const source = String(html).replace(/\r\n?/g, '\n').replace(BREAK_TAG, '\n');
    if(typeof DOMParser !== 'undefined'){
        try {
            const doc = new DOMParser().parseFromString(source, 'text/html');
            return tidyLines(doc.body.textContent || '');
        } catch(_error) {
        }
    }

    let out = source;
    let previous;
    do {
        previous = out;
        // No markup ends behind the last bracket, and searching there again for every open one is slow.
        const end = out.lastIndexOf('>') + 1;
        out = out.slice(0, end).replace(/<[^>]*>/g, '') + out.slice(end);
    } while(out !== previous);
    return tidyLines(out);
}

function mapDetails(o, json, legacy){
    ['token', 'description', 'image', 'website', 'pgpsig', 'name'].forEach((name) => {
        const value = textValue(o[name], name === 'description' || name === 'website');
        if(value)
            json[name] = value;
    });
    if(legacy && typeof o.title === 'string' && o.title)
        json.title = o.title;

    json.owner = {};
    if(o.owner){
        ['name', 'title', 'organization'].forEach((name) => {
            if(typeof o.owner[name] === 'string' && o.owner[name])
                json.owner[name] = o.owner[name];
        });
    }

    json.contacts = tisEntries(o.contacts);
    if(o.contact_address_line_1){
        json.contacts.push({
            type: 'address',
            data: o.contact_address_line_1 + ' ' + o.contact_address_line_2 + ', ' + o.contact_city + ', ' +
                o.contact_state_province + ' ' + o.contact_postal_code + ' ' + o.contact_country
        });
    }
    if(o.contact_email1)
        json.contacts.push({ type: 'email', data: o.contact_email1 });
    if(o.contact_email2)
        json.contacts.push({ type: 'email', data: o.contact_email2 });
    if(o.contact_phone)
        json.contacts.push({ type: 'phone', data: o.contact_phone });
    if(o.contact_fax)
        json.contacts.push({ type: 'fax', data: o.contact_fax });
    if(o.website_alternate1)
        json.contacts.push({ type: 'url', data: o.website_alternate1 });
    if(o.website_alternate2)
        json.contacts.push({ type: 'url', data: o.website_alternate2 });

    json.categories = tisEntries(o.categories, MAX_CATEGORIES);
    if(o.category)
        json.categories.push({ type: 'main', data: o.category });
    if(o.subcategory)
        json.categories.push({ type: 'sub', data: o.subcategory });
    if(o.category_custom)
        json.categories.push({ type: 'other', data: o.category_custom });

    json.social = tisEntries(o.social);
    if(o.website_social_facebook)
        json.social.push({ type: 'facebook', data: o.website_social_facebook });
    if(o.website_social_github)
        json.social.push({ type: 'github', data: o.website_social_github });
    if(o.website_social_twitter)
        json.social.push({ type: 'twitter', data: o.website_social_twitter });
    if(o.website_social_reddit)
        json.social.push({ type: 'reddit', data: o.website_social_reddit });
    if(o.website_social_linkedin)
        json.social.push({ type: 'linkedin', data: o.website_social_linkedin });
}

function mapMedia(o, json, ipfs, ar){
    json.images = tisEntries(o.images).map((item) => ({ ...item }));
    if(o.image){
        let found = false;
        json.images.forEach((item) => {
            if(item.data == o.image)
                found = true;
        });
        if(!found)
            json.images.push({ type: 'icon', data: o.image });
    }
    if(o.image_large)
        json.images.push({ type: 'large', name: o.image_title, data: o.image_large });
    if(o.image_large_hd)
        json.images.push({ type: 'hires', name: o.image_title, data: o.image_large_hd });
    json.images.forEach((item) => {
        if(typeof item.data !== 'string') return;
        if(ipfs.test(item.data))
            item.data = 'https://ipfsc.crystalsuite.com/' + String(item.data).replace(ipfs, '');
        if(ar.test(item.data))
            item.data = 'https://arweave.net/' + String(item.data).replace(ar, '');
    });

    json.audio = tisEntries(o.audio);
    if(typeof o.audio === 'string' && o.audio !== '')
        json.audio.push({ type: o.audio.slice(-3), data: o.audio });

    json.video = tisEntries(o.video);
    if(typeof o.video === 'string' && o.video !== '')
        json.video.push({ type: o.video.slice(-3), data: o.video });

    json.files = tisEntries(o.files, MAX_FILES);
    json.dns = tisEntries(o.dns);
}

function addDescriptionUrls(o, json){
    const description = textValue(o.description, true) || '';
    if(description.length > MAX_LEGACY_DESCRIPTION_CHARS) {
        throw new Error('Legacy description exceeds the text limit');
    }
    const urls = description.matchAll(/(((https?:\/\/)|(www\.))[^\s]+)/g);
    const images = ['gif', 'jpg', 'jpeg', 'gif', 'png'];
    const audios = ['m4a', 'mp3', 'wav'];
    const videos = ['mp4', 'mov', 'wmv'];
    const seenImages = new Set(json.images.map((item) => item.data));
    const seenAudio = new Set(json.audio.map((item) => item.data));
    const seenVideos = new Set((json.videos || []).map((item) => item.data));

    for(const [str] of urls){
        let [url] = str.split('?');
        url = url.replace(/"/g, '');
        const parts = url.split('.');
        const ext = parts[parts.length - 1].toLowerCase();
        if(images.includes(ext) && json.images){
            if(!seenImages.has(url) && json.images.length >= MAX_MEDIA)
                markTisListTruncated(json, 'images');
            if(!seenImages.has(url) && json.images.length < MAX_MEDIA){
                const type = /hires/.test(url) != -1 ? 'hires' : 'standard';
                json.images.push({ type, data: url });
                seenImages.add(url);
            }
        }
        if(videos.includes(ext) && json.videos){
            if(!seenVideos.has(url) && json.videos.length < MAX_MEDIA) {
                json.videos.push({ type: ext, data: url });
                seenVideos.add(url);
            }
        }
        if(audios.includes(ext) && json.audio){
            if(!seenAudio.has(url) && json.audio.length >= MAX_MEDIA)
                markTisListTruncated(json, 'audio');
            if(!seenAudio.has(url) && json.audio.length < MAX_MEDIA) {
                json.audio.push({ type: ext, data: url });
                seenAudio.add(url);
            }
        }
    }
}

function finalize(o, json){
    if(typeof o.html === 'string' && o.html)
        json.html = o.html;
    if(json.description)
        json.description = stripHtml(json.description);
}

export function legacyJsonToTis(o){
    const source = limitTisLists(o);
    for(const key of Object.keys(source)) {
        if(key === 'owner' || Array.isArray(source[key])) continue;
        if(textValue(source[key], true) === undefined) delete source[key];
    }
    const json = {};
    if(source[TRUNCATED_TIS_LISTS]) json[TRUNCATED_TIS_LISTS] = source[TRUNCATED_TIS_LISTS];
    const ipfs = /^ipfs:\/\//i;
    const ar = /^ar:/i;
    const legacy = isLegacyTis(source);

    if(typeof source.icon === 'string' && source.icon)
        source.image = source.icon;
    if(typeof source.image !== 'string') delete source.image;
    if(ipfs.test(source.image))
        source.image = 'https://ipfsc.crystalsuite.com/' + String(source.image).replace(ipfs, '');
    if(ar.test(source.image))
        source.image = 'https://arweave.net/' + String(source.image).replace(ar, '');

    mapDetails(source, json, legacy);
    mapMedia(source, json, ipfs, ar);
    addDescriptionUrls(source, json);
    finalize(source, json);
    return limitTisLists(json);
}
