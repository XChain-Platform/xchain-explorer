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
 * XChain Explorer - SSRF guard
 *
 * Canonical private/internal-address classifier, direct-egress options and a
 * dns.lookup-compatible shim shared by every outbound-fetch path that follows
 * an attacker-influenced URL.
 *
 ********************************************************************/

const netmod = require('net');
const http   = require('http');
const https  = require('https');

const DIRECT_HTTP_AGENT = new http.Agent();
const DIRECT_HTTPS_AGENT = new https.Agent();

// Non-global and special-use destinations an outbound fetch must not reach.
// Keep globally reachable exceptions such as 192.0.0.9, 192.0.0.10 and
// 2001:1::1 outside the broader IETF protocol-assignment blocks.
const NON_GLOBAL_SUBNETS = [
    ['0.0.0.0', 8, 'ipv4'],       ['10.0.0.0', 8, 'ipv4'],
    ['100.64.0.0', 10, 'ipv4'],   ['127.0.0.0', 8, 'ipv4'],
    ['169.254.0.0', 16, 'ipv4'],  ['172.16.0.0', 12, 'ipv4'],
    ['192.0.0.0', 29, 'ipv4'],    ['192.0.0.8', 32, 'ipv4'],
    ['192.0.0.11', 32, 'ipv4'],   ['192.0.0.12', 30, 'ipv4'],
    ['192.0.0.16', 28, 'ipv4'],   ['192.0.0.32', 27, 'ipv4'],
    ['192.0.0.64', 26, 'ipv4'],   ['192.0.0.128', 25, 'ipv4'],
    ['192.0.2.0', 24, 'ipv4'],    ['192.88.99.0', 24, 'ipv4'],
    ['192.168.0.0', 16, 'ipv4'],  ['198.18.0.0', 15, 'ipv4'],
    ['198.51.100.0', 24, 'ipv4'], ['203.0.113.0', 24, 'ipv4'],
    ['224.0.0.0', 4, 'ipv4'],     ['240.0.0.0', 4, 'ipv4'],
    ['::', 128, 'ipv6'],          ['::1', 128, 'ipv6'],
    ['100::', 64, 'ipv6'],        ['100:0:0:1::', 64, 'ipv6'],
    ['2001::', 23, 'ipv6'],       ['2001:db8::', 32, 'ipv6'],
    ['3fff::', 20, 'ipv6'],       ['5f00::', 16, 'ipv6'],
    ['fc00::', 7, 'ipv6'],        ['fe80::', 10, 'ipv6'],
    ['fec0::', 10, 'ipv6'],       ['ff00::', 8, 'ipv6']
];
const NON_GLOBAL_BLOCKS = new netmod.BlockList();
for (const [network, prefix, family] of NON_GLOBAL_SUBNETS)
    NON_GLOBAL_BLOCKS.addSubnet(network, prefix, family);

// More-specific assignments inside 2001::/23 that IANA marks globally
// reachable. Check these before applying the non-global parent block.
const GLOBAL_IETF_EXCEPTIONS = [
    ['2001:1::1', 128], ['2001:1::2', 128], ['2001:1::3', 128],
    ['2001:3::', 32], ['2001:4:112::', 48],
    ['2001:20::', 28], ['2001:30::', 28]
];
const GLOBAL_IETF_BLOCKS = new netmod.BlockList();
for (const [network, prefix] of GLOBAL_IETF_EXCEPTIONS)
    GLOBAL_IETF_BLOCKS.addSubnet(network, prefix, 'ipv6');

const PROXY_ENV_KEYS = ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy'];
const configEnv = () => require('../config.js').env;
let proxyEnvWarned = false;

// A proxy resolves the destination host itself, so the lookup guard never sees
// the real target. Guarded requests therefore always connect directly; when the
// environment names a proxy, say once that it is being ignored so a deployment
// that depends on one finds out from the log instead of from failed fetches.
function warnIgnoredProxyEnv(log) {
    if (proxyEnvWarned) return false;
    const set = PROXY_ENV_KEYS.filter((key) => configEnv()[key]);
    if (!set.length) return false;
    proxyEnvWarned = true;
    log('[ssrf_guard] ' + set.join(', ') + ' ignored: guarded fetches connect directly');
    return true;
}

// A guarded lookup only validates the socket destination. Keep forward proxies
// and proxy-aware global agents out of requests that depend on that lookup.
function directEgressOptions(log = console.warn) {
    warnIgnoredProxyEnv(log);
    return {
        proxy: false,
        httpAgent: DIRECT_HTTP_AGENT,
        httpsAgent: DIRECT_HTTPS_AGENT
    };
}

// Axios timeout becomes an idle timer after response headers arrive. Pair it
// with this signal when a guarded request also needs a total wall-clock bound.
function egressSignal(deadlineMs, clientSignal) {
    const deadline = AbortSignal.timeout(deadlineMs);
    return clientSignal ? AbortSignal.any([deadline, clientSignal]) : deadline;
}

// Expand an IPv6 literal to its eight 16-bit groups, so every spelling of one
// address classifies alike. Returns null when the text cannot be read as IPv6,
// which the caller treats as a refusal rather than a pass.
function expandIpv6(text) {
    let rest = text;
    // A trailing dotted quad carries the low 32 bits; rewrite it as two hex
    // groups so the rest of the parse is uniform.
    const dotted = /(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(rest);
    if (dotted) {
        const o = dotted[1].split('.').map(Number);
        if (o.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return null;
        rest = rest.slice(0, rest.length - dotted[1].length)
            + ((o[0] << 8) | o[1]).toString(16) + ':' + ((o[2] << 8) | o[3]).toString(16);
    }
    const halves = rest.split('::');
    if (halves.length > 2) return null;
    const pieces = (s) => {
        if (s === '') return [];
        const out = [];
        for (const p of s.split(':')) {
            if (!/^[0-9a-f]{1,4}$/i.test(p)) return null;
            out.push(parseInt(p, 16));
        }
        return out;
    };
    const head = pieces(halves[0]);
    const tail = (halves.length === 2) ? pieces(halves[1]) : [];
    if (head === null || tail === null) return null;
    if (halves.length === 1) return (head.length === 8) ? head : null;
    const gap = 8 - head.length - tail.length;
    if (gap < 1) return null;
    return head.concat(new Array(gap).fill(0), tail);
}

// Classify a resolved IP literal as non-global or special-use space that an
// outbound fetch must refuse. An IPv6 zone id (fe80::1%eth0) is stripped and an
// IPv6 literal is expanded first, so alternate spellings and translation
// prefixes cannot smuggle a blocked target past the check.
function isPrivateAddress(ip) {
    let addr = String(ip).trim()
        .replace(/^\[|\]$/g, '')       // strip [ ] brackets around IPv6 literals
        .replace(/%.*$/, '');          // strip IPv6 zone id (fe80::1%eth0)

    if (netmod.isIP(addr) === 6) {
        const g = expandIpv6(addr);
        // Fail closed: an IPv6 literal Node accepts but this parser cannot read
        // is refused, never passed through unclassified.
        if (!g) return true;
        if ((g[0] & 0xfe00) === 0xfc00) return true;   // fc00::/7 unique-local
        if ((g[0] & 0xffc0) === 0xfe80) return true;   // fe80::/10 link-local
        // The low 32 bits are an IPv4 destination under the mapped (::ffff:0:0/96),
        // translated (::ffff:0:0:0/96) and compatible (::/96) prefixes, so classify
        // all three on the v4 list below. The URL parser emits the mapped form in
        // hex pieces (::ffff:7f00:1), which a "::ffff:" prefix strip left as
        // unmatchable residue.
        const v4of = (hi, lo) => [hi >>> 8, hi & 0xff, lo >>> 8, lo & 0xff].join('.');
        const mapped = (g[0] | g[1] | g[2] | g[3]) === 0
            && ((g[4] === 0 && (g[5] === 0xffff || g[5] === 0)) || (g[4] === 0xffff && g[5] === 0));
        if (mapped)
            addr = v4of(g[6], g[7]);
        // A NAT64 gateway forwards the well-known 64:ff9b::/96 to the IPv4 in its
        // low 32 bits, so that address is classified on the v4 list (RFC 6052).
        const nat64 = g[0] === 0x64 && g[1] === 0xff9b;
        if (nat64 && (g[2] | g[3] | g[4] | g[5]) === 0)
            addr = v4of(g[6], g[7]);
        // Refuse the rest of 64:ff9b::/32: the local-use /48 places its IPv4 where
        // the operator chose (RFC 8215), and the remainder is unallocated.
        else if (nat64)
            return true;
        // A 6to4 relay forwards 2002::/16 to the IPv4 in bits 16-47 (RFC 3056).
        if (g[0] === 0x2002)
            addr = v4of(g[1], g[2]);
    } else {
        addr = addr.replace(/^::ffff:/i, '');   // mapped text net.isIP rejects
    }

    const family = netmod.isIP(addr);
    if(family === 4) return NON_GLOBAL_BLOCKS.check(addr, 'ipv4');
    if(family === 6) {
        if(GLOBAL_IETF_BLOCKS.check(addr, 'ipv6')) return false;
        return NON_GLOBAL_BLOCKS.check(addr, 'ipv6');
    }
    return true;
}

// Build a dns.lookup-compatible shim (hostname, options, callback) that rejects
// with a RELAY_DENIED error when the hostname resolves to a private address.
// Handing this to axios/http as the `lookup` option validates the address the
// client is ABOUT to connect to, with no gap between the check and the
// connection: it closes the DNS-name and DNS-rebinding bypasses of a literal
// hostname blocklist, and (because follow-redirects reuses the request options)
// re-validates every redirect hop, not just the first URL. `dnsModule` is
// injectable for testing; defaults to the real dns module.
function makeSafeLookup(dnsModule) {
    const dns = dnsModule || require('dns');
    return function safeLookup(hostname, options, callback) {
        if (typeof options === 'function') { callback = options; options = {}; }
        dns.lookup(hostname, options, (err, address, family) => {
            if (err) return callback(err);
            const entries = Array.isArray(address) ? address : [{ address, family }];
            for (const e of entries) {
                if (isPrivateAddress(e.address)) {
                    const denied = new Error('Destination resolves to a non-permitted address');
                    denied.code = 'RELAY_DENIED';
                    return callback(denied);
                }
            }
            callback(null, address, family);
        });
    };
}

module.exports = { isPrivateAddress, makeSafeLookup, directEgressOptions, egressSignal, warnIgnoredProxyEnv };
