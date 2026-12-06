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
 * XChain Explorer - token-page bridge routes
 *
 * Mounts the pre-wildcard JSON reads used by token.html. The invariant
 * comes from the hub; transfers and applied policy come from the routed
 * coin's co-located hub mirror plus its local indexer state.
 * Caches successful hub invariant results for at most 5 seconds and shares
 * one in-flight call per route coin and RPC parameter set. Errors are never cached.
 *
 ********************************************************************/

'use strict';

const coins = require('../coins');
const { getLogger } = require('../observability');
const log = getLogger();
const BRIDGE_INVARIANT_CACHE_MS = 5000;

function createBridgePanelHandlers(getExplorer, hubConnector){
    const error = (res, status, message, code) =>
        res.status(status).json({ error: message, code });

    const nativeTickFor = (tick, chain) => {
        const dot = tick.indexOf('.');
        const root = dot > 0 ? tick.slice(0, dot).toUpperCase() : '';
        return coins.ALLOWED_COINS.includes(root) && root !== String(chain || '').toUpperCase()
            ? tick.slice(dot + 1) : tick;
    };

    const tickParam = (req, res) => {
        const tick = String((req.params && req.params.tick) || '').trim();
        if(!tick || tick.length > 250 || /[\x00-\x1f\x7f]/.test(tick)){
            error(res, 400, 'Invalid token tick.', 'INVALID_TICK');
            return null;
        }
        return tick;
    };

    return {
        invariant: bridgeInvariantHandler(hubConnector, tickParam, error, nativeTickFor),
        transfers: bridgeTransfersHandler(getExplorer, tickParam, error, nativeTickFor),
        appliedPolicy: appliedPolicyHandler(getExplorer, tickParam, error, nativeTickFor)
    };
}

function bridgeInvariantHandler(hubConnector, tickParam, error, nativeTickFor){
    const readInvariant = invariantResultReader(hubConnector);
    // The two by-design gaps answer 200 so a token page logs no error; the
    // panel reads `available: false` as "could not ask", never as "no copies".
    const notAvailable = (res, reason) => res.json({ available: false, reason });
    return async function invariant(req, res){
        const tick = tickParam(req, res);
        if(tick === null) return;
        // No hub endpoint at all: a standalone explorer cannot ask, which is not a fault.
        if(!hubConnector)
            return notAvailable(res, 'HUB_NOT_CONFIGURED');
        const routeCoin = String((req.params && req.params.coin) || '').toUpperCase();
        const chain = coins.ALLOWED_COINS.find(coin =>
            routeCoin === coin || routeCoin === 'T' + coin || routeCoin === 'R' + coin);
        if(!chain)
            return error(res, 404, 'Unknown coin.', 'UNKNOWN_COIN');
        const nativeTick = nativeTickFor(tick, chain);
        try {
            const { result, out } = await readInvariant(routeCoin, { tick: nativeTick });
            // Every hub endpoint answered "method not found": its build predates the read.
            if((result === null || result === undefined) && out.allEndpointsMethodNotFound === true)
                return notAvailable(res, 'HUB_METHOD_MISSING');
            // Unreachable, refused, or a degraded health body (DB down) in place of a result.
            if(result === null || result === undefined || typeof result !== 'object' ||
               result.status === 'degraded'){
                log.warn('BRIDGE_INVARIANT_READ_FAILED', { failures: out.failures, rpcError: out.rpcError });
                return error(res, 503, 'Bridge invariant is unavailable.', 'BRIDGE_INVARIANT_UNAVAILABLE');
            }
            // Rename the hub's native key to the rooted spelling the page displays.
            if(nativeTick !== tick && Object.prototype.hasOwnProperty.call(result, nativeTick))
                return res.json({ [tick]: result[nativeTick] });
            return res.json(result);
        } catch(err){
            log.warn('BRIDGE_INVARIANT_READ_FAILED', { err: err && err.message ? err.message : err });
            return error(res, 503, 'Bridge invariant is unavailable.', 'BRIDGE_INVARIANT_UNAVAILABLE');
        }
    };
}

function isBridgeInvariantResult(result){
    return result !== null && result !== undefined && typeof result === 'object' && result.status !== 'degraded';
}

function invariantResultReader(hubConnector){
    const entries = new Map();
    return async function readInvariant(routeCoin, params){
        const now = Date.now();
        for(const [key, entry] of entries){
            if(!entry.pending && entry.expiresAt <= now) entries.delete(key);
        }
        const key = JSON.stringify([routeCoin, params]);
        const cached = entries.get(key);
        if(cached) return cached.promise;

        const out = {};
        const entry = { pending: true, expiresAt: 0, promise: null };
        entry.promise = Promise.resolve().then(() => hubConnector.call({
            jsonrpc: '2.0', method: 'getbridgeinvariant', params, id: 1
        }, { attempts: 1, out })).then(result => {
            entry.pending = false;
            if(isBridgeInvariantResult(result)) entry.expiresAt = Date.now() + BRIDGE_INVARIANT_CACHE_MS;
            else entries.delete(key);
            return { result, out };
        }, err => {
            entries.delete(key);
            throw err;
        });
        entries.set(key, entry);
        return entry.promise;
    };
}

function bridgeTransfersHandler(getExplorer, tickParam, error, nativeTickFor){
    return async function transfers(req, res){
        const tick = tickParam(req, res);
        if(tick === null) return;
        const coin = String((req.params && req.params.coin) || '').toUpperCase();
        const explorer = getExplorer();
        const db = explorer && explorer.db;
        const source = db && db.checkpointDb && db.checkpointDb[coin];
        if(!db || typeof db.getBridgeTransfers !== 'function' || !source ||
           !/^[A-Za-z0-9_$]+$/.test(String(source.name || '')))
            return error(res, 503, 'Bridge transfers are unavailable.', 'BRIDGE_TRANSFERS_UNAVAILABLE');

        // Locks store the native tick while burns store ORIGIN.TICK. Read both
        // spellings so either chain's token page shows both directions. Native
        // subassets retain their dot because only a known foreign root is removed.
        const nativeTick = nativeTickFor(tick, source.chain);
        const copyTick = nativeTick === tick ? String(source.chain) + '.' + nativeTick : tick;

        try {
            const rows = await db.getBridgeTransfers({ coin, schema: source.name, network: source.network,
                tick: nativeTick, copyTick, chain: source.chain, limit: 100 });
            return res.json(Array.isArray(rows) ? rows : []);
        } catch(err){
            log.warn('BRIDGE_TRANSFERS_READ_FAILED', { coin, err: err && err.message ? err.message : err });
            return error(res, 503, 'Bridge transfers are unavailable.', 'BRIDGE_TRANSFERS_UNAVAILABLE');
        }
    };
}

function appliedPolicyHandler(getExplorer, tickParam, error, nativeTickFor){
    return async function appliedPolicy(req, res){
        const tick = tickParam(req, res);
        if(tick === null) return;
        const coin = String((req.params && req.params.coin) || '').toUpperCase();
        const explorer = getExplorer();
        const db = explorer && explorer.db;
        const source = db && db.checkpointDb && db.checkpointDb[coin];
        if(!db || typeof db.getAppliedPolicy !== 'function' || !source ||
           !/^[A-Za-z0-9_$]+$/.test(String(source.name || '')))
            return error(res, 503, 'Applied bridge policy is unavailable.', 'APPLIED_POLICY_UNAVAILABLE');

        const dot = tick.indexOf('.');
        const origin = dot > 0 ? tick.slice(0, dot).toUpperCase() : '';
        if(!coins.ALLOWED_COINS.includes(origin) || origin === String(source.chain || '').toUpperCase())
            return res.json(null);

        try {
            const applied = await db.getAppliedPolicy({
                coin, schema: source.name, network: source.network, origin,
                tick: nativeTickFor(tick, source.chain), copyTick: tick
            });
            return res.json(applied || null);
        } catch(err){
            log.warn('APPLIED_POLICY_READ_FAILED', { coin, err: err && err.message ? err.message : err });
            return error(res, 503, 'Applied bridge policy is unavailable.', 'APPLIED_POLICY_UNAVAILABLE');
        }
    };
}

// Hub endpoints for the invariant read. NO_HUB only moves config onto the local
// file; HUB_URL still names the hub for reads (the price oracle uses it too), so
// a standalone explorer with HUB_URL set can still ask for the invariant.
function bridgeHubEndpoints(hubEndpoints, env){
    if(Array.isArray(hubEndpoints) && hubEndpoints.length) return hubEndpoints;
    const hubUrl = String((env && env.HUB_URL) || '').trim();
    return /^https?:\/\//.test(hubUrl) ? [hubUrl] : null;
}

function mountBridgePanelRoutes(app, getExplorer, hubConnector){
    const handlers = createBridgePanelHandlers(getExplorer, hubConnector);
    app.get('/:coin/api/bridge-invariant/:tick', (req, res) => handlers.invariant(req, res));
    app.get('/:coin/api/bridge-transfers/:tick', (req, res) => handlers.transfers(req, res));
    app.get('/:coin/api/applied-policy/:tick', (req, res) => handlers.appliedPolicy(req, res));
}

module.exports = { createBridgePanelHandlers, mountBridgePanelRoutes, bridgeHubEndpoints };
