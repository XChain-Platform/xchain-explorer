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
 * XChain Explorer - fetching a picture or an info file for the icon worker
 *
 * The addresses come from strangers. Every request goes through the guarded fetch:
 * only the two web ports, never a private address, checked again at every redirect,
 * with a limit on time and size. Of a moving GIF only the start is fetched.
 *
 ********************************************************************/

'use strict';

const { httpFetchAnswer, rejectPrivateLiteral } = require('./downloader/fetch.js');
const { addressesOf, GIF_START_BYTES } = require('../share/outside.js');
const { pictureType } = require('../share/picture_type.js');
const { MAX_PICTURE_BYTES } = require('../share/budget.js');
const { inspectPicture } = require('../share/draw/inspect.js');
const ssrfGuard = require('../http/ssrf_guard.js');
const { sha256 } = require('./names.js');

const FETCH_MS = 20 * 1000;

function webOnly(address){
    const url = new URL(address);
    if(!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('address refused');
    rejectPrivateLiteral(address);
}

class Outside {
    // rejectAddress and lookup are replaced only by tests, whose outside world is this machine.
    constructor({ axios, dns, lookup = ssrfGuard.makeSafeLookup(dns), rejectAddress = webOnly }, { fetchMs = FETCH_MS, maxBytes = MAX_PICTURE_BYTES } = {}){
        Object.assign(this, { axios, lookup, rejectAddress, fetchMs, maxBytes });
    }

    async request(url, until, gifBytes, { known, turn, redirect }){
        await turn();
        const left = Math.min(this.fetchMs, Math.floor(until - performance.now()));
        if(left < 100) throw new Error('no time left');
        return httpFetchAnswer({
            cfg: { fetchTimeoutMs: left, fetchDeadlineMs: left, maxBytes: this.maxBytes },
            rejectPrivateLiteral: this.rejectAddress,
            known,
            redirect,
            enough: (head) => gifBytes && pictureType(head) === 'image/gif' ? gifBytes : null
        }, url, { axios: this.axios, SAFE_LOOKUP: this.lookup });
    }

    async download(url, until, whole, asking){
        if(whole) return this.request(url, until, 0, asking);
        const answer = await this.request(url, until, GIF_START_BYTES, asking);
        const { bytes } = answer;
        if(!bytes) return answer;
        // A first picture longer than the usual start gets a second try with all that is allowed.
        const cut = bytes.length === GIF_START_BYTES && pictureType(bytes) === 'image/gif' && inspectPicture(bytes).problem === 'cut-file';
        return cut ? this.request(url, until, this.maxBytes, { ...asking, known: {} }) : answer;
    }

    /**
     * @param {string} address
     * @param {object} options until: the end of this token's time, as performance.now() counts;
     *        hash: what the bytes must add up to, when the chain says so; whole: also of a GIF
     *        everything; known: the answer of an earlier time, to ask only for a newer one;
     *        more: awaited before every request after the first; redirect: called before every
     *        redirect. An error of these two with notNow ends the fetch
     * @returns {Promise<{bytes: Buffer|null, url: string, etag?: string, modified?: string}>} url: which
     *          address answered; bytes: null when the file is still the known version
     */
    async get(address, { until, hash, whole = Boolean(hash), known = {}, more, redirect }){
        let last = null;
        let requests = 0;
        const turn = async () => { if(requests++ && more) await more(); };
        this.rejectAddress(address);
        for(const url of addressesOf(address)){
            try {
                // One server's word for a version means nothing at another address.
                const answer = await this.download(url, until, whole, { known: known.via === url ? known : {}, turn, redirect });
                if(hash && sha256(answer.bytes) !== hash) throw new Error('not the file the chain names');
                return { ...answer, url };
            } catch(error){
                if(error.notNow) throw error;
                last = error;
            }
        }
        throw last;
    }
}

module.exports = { Outside };
