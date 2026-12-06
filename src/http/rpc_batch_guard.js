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
 * XChain Explorer - JSON-RPC batch-size cap
 *
 * express-json-rpc-router dispatches EVERY element of a batch array
 * concurrently. Both protections in front of it count an HTTP REQUEST, not a
 * call: the per-IP rate limiter charges one token per request, and the global
 * concurrency gate occupies one in-flight slot per request. The 10 KB body
 * ceiling holds roughly 200 call objects, and the only exposed method, ping,
 * draws a pooled MariaDB connection for its SELECT 1 probe - so one request
 * from one IP can pin the pool while the gate that exists precisely to stop a
 * pool-pinning stampede counts it as a single caller. Cap the CARDINALITY
 * before dispatch.
 *
 * Its own module, like src/http/concurrency_gate.js, so it is unit-testable without
 * booting the API. The error shape matches the same guard already shipping in
 * xchain-encoder, xchain-decoder and xchain-utxo-tracker.
 *
 ********************************************************************/

'use strict';

// Parse the cap from the environment. A missing or unparseable value keeps the
// caller's default (fail-safe: a typo must not silently remove the cap), and so
// does a non-positive one - unlike the concurrency gate, there is no legitimate
// reason to disable a batch ceiling, and 0 would otherwise reject every batch.
function resolveMaxBatch(rawValue, defaultMax){
    const parsed = parseInt(rawValue, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultMax;
}

/**
 * Build the batch-cap middleware.
 *
 * Only an ARRAY body is a JSON-RPC batch; a single call object, an absent body
 * and a non-JSON request all fall straight through to next().
 *
 * @param {number} maxBatch Maximum call objects in one batch array.
 * @returns {function} Express middleware.
 */
function makeRpcBatchGuard(maxBatch){
    return function rpcBatchGuard(req, res, next){
        if(Array.isArray(req.body)){
            // JSON-RPC 2.0 section 6: an empty array is one Invalid Request, not an empty reply.
            if(req.body.length === 0){
                return res.status(400).json({
                    jsonrpc: '2.0', id: null,
                    error: { code: -32600, message: 'Invalid Request: empty batch' }
                });
            }
            if(req.body.length > maxBatch){
                return res.status(400).json({
                    jsonrpc: '2.0', id: null,
                    error: { code: -32600, message: 'Batch too large (max ' + maxBatch + ' requests per call)' }
                });
            }
            // The router destructures and dereferences every element, so a
            // null, number, string or nested array makes it reject unhandled
            // and Express answers an HTML 500 with a stack. Refuse the whole
            // batch up front as an Invalid Request instead.
            const bad = req.body.findIndex((el) => el === null || typeof el !== 'object' || Array.isArray(el));
            if(bad !== -1){
                return res.status(400).json({
                    jsonrpc: '2.0', id: null,
                    error: { code: -32600, message: 'Invalid Request: batch element ' + bad + ' is not a call object' }
                });
            }
        }
        next();
    };
}

/**
 * Refuse call objects that lack jsonrpc "2.0" with a spec envelope.
 *
 * The router's own wrong-version reply omits the jsonrpc member, and a
 * non-JSON POST reaches it as the {} default. Answer here so every refusal
 * carries jsonrpc "2.0". Drop valid notification elements from batches because
 * every exposed method is a read and the router does not await notifications;
 * avoid letting dispatched work outlive the concurrency-gate slot.
 *
 * @returns {function} Express middleware.
 */
function versionErrorReply(call){
    const id = (typeof call.id === 'string' || typeof call.id === 'number') ? call.id : null;
    return {
        jsonrpc: '2.0', id,
        error: { code: -32600, message: 'Invalid Request, wrong version - ' + (typeof call.jsonrpc === 'string' ? call.jsonrpc : 'undefined') }
    };
}

function rpcVersionGuard(req, res, next){
    const body = req.body;
    if(body !== null && typeof body === 'object' && !Array.isArray(body)){
        if(body.jsonrpc !== '2.0') return res.status(200).json(versionErrorReply(body));
        return next();
    }
    if(!Array.isArray(body)) return next();

    const valid = body.filter((call) => call.jsonrpc === '2.0');
    const invalidReplies = body.filter((call) => call.jsonrpc !== '2.0').map(versionErrorReply);
    const dispatchable = valid.filter((call) => call.id != null);
    if(dispatchable.length === 0){
        if(invalidReplies.length) return res.status(200).json(invalidReplies);
        return res.status(204).end();
    }
    if(dispatchable.length === body.length) return next();

    req.body = dispatchable;
    if(invalidReplies.length){
        const send = res.send.bind(res);
        res.send = function mergeVersionErrors(reply){
            res.send = send;
            return send(Array.isArray(reply) ? reply.concat(invalidReplies) : invalidReplies);
        };
    }
    next();
}

module.exports = { resolveMaxBatch, makeRpcBatchGuard, rpcVersionGuard, versionErrorReply };
