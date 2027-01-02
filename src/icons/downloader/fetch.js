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
 **********************************************************************
 *
 * The guarded fetch of an address a stranger wrote
 *
 * Used by the icon worker (icons/outside.js) and the link cards (share/outside.js):
 * the egress-policy gate every request and redirect passes, and the GET that is
 * read piece by piece. `dl` carries the caller's limits and its gate, which may be
 * narrower than the one here; `deps` carries axios and the DNS guard, handed in so
 * that a suite can replace both.
 *
 ********************************************************************/

const netmod  = require('net');
const { isPrivateAddress, directEgressOptions, egressSignal } = require('../../http/ssrf_guard');

// The egress-policy gate for this pipeline: both checks an icon URL must pass
// before a socket opens, and again on every redirect hop.
//
// SSRF: the dns.lookup shim (SAFE_LOOKUP) only fires for DNS-name hosts; Node's
// net.connect skips a custom `lookup` when the host is an IP literal, so a URL
// like http://169.254.169.254/x.json or http://127.0.0.1:6379/x.png would bypass
// the shim and connect straight to an internal/metadata address. Check literal
// hosts against the canonical classifier before connecting (and again on each
// redirect hop, since a Location: can also point at a literal IP).
//
// WEB PORTS ONLY: the same rule /relay enforces (processRelayRequest), for the
// same reason and over the same class of attacker-written URLs. Token icons
// live on ordinary web servers, so nothing legitimate needs another port,
// while an unrestricted port turns this fetch into a probe for services
// (databases, admin panels) sitting on a PUBLIC address, which is exactly what
// the private-range check above lets through.
function rejectPrivateLiteral(rawUrl){
    let parsed;
    try { parsed = new URL(rawUrl); }
    catch(_){ return; } // malformed URL: axios/URL will reject it downstream
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    if(netmod.isIP(host) && isPrivateAddress(host)){
        const e = new Error('Destination is a non-permitted address');
        e.code = 'RELAY_DENIED';
        throw e;
    }
    // Read the port the way /relay does: empty means the protocol's default.
    const port = (parsed.port === '') ? (parsed.protocol === 'https:' ? '443' : '80') : parsed.port;
    if(!['80', '443'].includes(port)){
        const e = new Error('Destination port is not permitted');
        e.code = 'RELAY_DENIED';
        throw e;
    }
}

// What every guarded GET is sent with. SSRF guard: icon source URLs come from
// on-chain token descriptions (fully attacker-controlled: anyone can ISSUE a token
// with any description), so this fetch must refuse to connect to
// private/internal/metadata addresses. The lookup shim validates the address axios
// is about to connect to and, because follow-redirects reuses these options,
// re-validates every DNS-name redirect hop. beforeRedirect additionally re-checks a
// literal-IP redirect target (which the shim skips).
function guardedOptions(dl, SAFE_LOOKUP){
    return {
        ...directEgressOptions(),
        timeout:          dl.cfg.fetchTimeoutMs,
        signal:           egressSignal(dl.cfg.fetchDeadlineMs),
        maxRedirects:     3,
        lookup:           SAFE_LOOKUP,
        beforeRedirect:   (options) => { dl.rejectPrivateLiteral(options.href || (options.protocol + '//' + options.hostname)); },
        headers: { 'User-Agent': 'xchain-icons/2.0' },
        validateStatus: s => s >= 200 && s < 300,
    };
}

function fetchError(e){
    if(e.code === 'ERR_CANCELED' || ['CanceledError', 'AbortError', 'TimeoutError'].includes(e.name))
        return new Error('fetch deadline exceeded');
    if(e.response) return new Error(`HTTP ${e.response.status}`);
    return new Error(e.code || e.message || 'fetch failed');
}

// What a server calls this version of a file. It is a stranger's word and goes back to
// that server, so only what has the form of such a word is kept.
const ETAG = /^(?:W\/)?"[\x21\x23-\x7e]{1,200}"$/;
const HTTP_DATE = /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/;

function versionOf(headers){
    const { etag, 'last-modified': modified } = headers || {};
    return { ...(ETAG.test(etag) ? { etag } : {}), ...(HTTP_DATE.test(modified) ? { modified } : {}) };
}

// The question "only if it is no longer this version", or nothing when no version is known.
function onlyIfChanged({ etag, modified } = {}){
    return { ...(etag ? { 'If-None-Match': etag } : {}), ...(modified ? { 'If-Modified-Since': modified } : {}) };
}

// Enough of a body to tell its type.
const HEAD_BYTES = 16;

// The guarded GET, read piece by piece. dl.enough(head) names how many bytes
// of this body are wanted, so a large moving picture is cut after its first frame;
// any other body past maxBytes is refused. The signal ends a body that never does.
// With dl.known the server may answer that the file is still that version: bytes is null then.
// dl.redirect is called before each redirect is followed, and may refuse it by throwing.
async function httpFetchAnswer(dl, url, deps){
    const { axios, SAFE_LOOKUP } = deps;
    dl.rejectPrivateLiteral(url);
    const condition = onlyIfChanged(dl.known);
    const asksForChange = Object.keys(condition).length > 0;
    let stream = null;
    let refusal = null;
    try {
        const options = guardedOptions(dl, SAFE_LOOKUP);
        const resp = await axios.get(url, {
            ...options,
            beforeRedirect:   (next) => {
                options.beforeRedirect(next);
                // axios hides an error thrown here behind one of its own.
                try { if(dl.redirect) dl.redirect(); } catch(error){ refusal = error; throw error; }
            },
            // Any type: asked for JSON, a gateway wraps the file in it.
            headers:          { ...options.headers, ...condition, Accept: '*/*', Range: `bytes=0-${dl.cfg.maxBytes - 1}` },
            validateStatus:   status => options.validateStatus(status) || (asksForChange && status === 304),
            responseType:     'stream',
            maxContentLength: Infinity,
        });
        stream = resp.data;
        const version = versionOf(resp.headers);
        if(resp.status === 304) return { bytes: null, ...version };
        const chunks = [];
        let total = 0;
        let wanted;
        for await (const chunk of stream){
            chunks.push(chunk);
            total += chunk.length;
            if(wanted === undefined && total >= HEAD_BYTES) wanted = dl.enough(Buffer.concat(chunks, total));
            if(wanted !== undefined && wanted !== null && total >= wanted) return { bytes: Buffer.concat(chunks, total).subarray(0, wanted), ...version };
            if(total > dl.cfg.maxBytes) throw new Error('body too large');
        }
        // A range that stops short is a cut picture, not a whole one.
        const whole = /\/(\d+)$/.exec(String((resp.headers && resp.headers['content-range']) || ''));
        if(whole && Number(whole[1]) > total) throw new Error('body too large');
        return { bytes: Buffer.concat(chunks, total), ...version };
    } catch (e){
        throw refusal || fetchError(e);
    } finally {
        if(stream && typeof stream.destroy === 'function') stream.destroy();
    }
}

/** The same for a caller that only wants the bytes. */
async function httpFetchStart(dl, url, deps){
    return (await httpFetchAnswer(dl, url, deps)).bytes;
}

module.exports = { rejectPrivateLiteral, httpFetchStart, httpFetchAnswer };
