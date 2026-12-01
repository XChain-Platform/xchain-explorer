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

export function stripHtml(html){
    if(typeof DOMParser !== 'undefined'){
        try {
            const doc = new DOMParser().parseFromString(String(html), 'text/html');
            return doc.body.textContent || '';
        } catch(_error) {
        }
    }

    let out = String(html);
    let previous;
    do {
        previous = out;
        out = out.replace(/<[^>]*>/g, '');
    } while(out !== previous);
    return out;
}

function mapDetails(o, json, legacy){
    ['token', 'description', 'image', 'website', 'pgpsig', 'name'].forEach((name) => {
        if(o[name])
            json[name] = o[name];
    });
    if(legacy && o.title)
        json.title = o.title;

    json.owner = {};
    if(o.owner){
        ['name', 'title', 'organization'].forEach((name) => {
            if(o.owner[name])
                json.owner[name] = o.owner[name];
        });
    }

    json.contacts = typeof o.contacts === 'object' ? o.contacts : [];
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

    json.categories = typeof o.categories === 'object' ? o.categories : [];
    if(o.category)
        json.categories.push({ type: 'main', data: o.category });
    if(o.subcategory)
        json.categories.push({ type: 'sub', data: o.subcategory });
    if(o.category_custom)
        json.categories.push({ type: 'other', data: o.category_custom });

    json.social = typeof o.social === 'object' ? o.social : [];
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
    json.images = typeof o.images === 'object' ? o.images : [];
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
        if(ipfs.test(item.data))
            item.data = 'https://ipfsc.crystalsuite.com/' + String(item.data).replace(ipfs, '');
        if(ar.test(item.data))
            item.data = 'https://arweave.net/' + String(item.data).replace(ar, '');
    });

    json.audio = typeof o.audio === 'object' ? o.audio : [];
    if(o.audio != '' && typeof o.audio === 'string')
        json.audio.push({ type: o.audio.slice(-3), data: o.audio });

    json.video = typeof o.video === 'object' ? o.video : [];
    if(o.video != '' && typeof o.video === 'string')
        json.video.push({ type: o.video.slice(-3), data: o.video });

    json.files = typeof o.files === 'object' ? o.files : [];
    json.dns = typeof o.dns === 'object' ? o.dns : [];
}

function addDescriptionUrls(o, json){
    const urls = String(o.description).match(/(((https?:\/\/)|(www\.))[^\s]+)/g);
    const images = ['gif', 'jpg', 'jpeg', 'gif', 'png'];
    const audios = ['m4a', 'mp3', 'wav'];
    const videos = ['mp4', 'mov', 'wmv'];

    if(urls){
        urls.forEach((str) => {
            let [url] = String(str).split('?');
            url = url.replace(/"/g, '');
            const parts = url.split('.');
            const ext = parts[parts.length - 1].toLowerCase();
            let found = false;

            if(images.includes(ext) && json.images){
                json.images.forEach((item) => {
                    if(item.data == url)
                        found = true;
                });
                if(!found){
                    const type = /hires/.test(url) != -1 ? 'hires' : 'standard';
                    json.images.push({ type, data: url });
                }
            }
            if(videos.includes(ext) && json.videos){
                json.videos.forEach((item) => {
                    if(item.data == url)
                        found = true;
                });
                if(!found)
                    json.videos.push({ type: ext, data: url });
            }
            if(audios.includes(ext) && json.audio){
                json.audio.forEach((item) => {
                    if(item.data == url)
                        found = true;
                });
                if(!found)
                    json.audio.push({ type: ext, data: url });
            }
        });
    }
}

function finalize(o, json){
    if(o.html)
        json.html = o.html;
    if(json.description)
        json.description = stripHtml(String(json.description)).trim();
}

export function legacyJsonToTis(o){
    const copy = o === undefined ? undefined : JSON.parse(JSON.stringify(o));
    const source = copy || {};
    const json = {};
    const ipfs = /^ipfs:\/\//i;
    const ar = /^ar:/i;
    const legacy = isLegacyTis(source);

    if(source.icon)
        source.image = source.icon;
    if(ipfs.test(source.image))
        source.image = 'https://ipfsc.crystalsuite.com/' + String(source.image).replace(ipfs, '');
    if(ar.test(source.image))
        source.image = 'https://arweave.net/' + String(source.image).replace(ar, '');

    mapDetails(source, json, legacy);
    mapMedia(source, json, ipfs, ar);
    addDescriptionUrls(source, json);
    finalize(source, json);
    return json;
}
