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
 * Serve-side FILE payload decompression.
 *
 * The explorer is a READER, and readers face hostile input: COMPRESSION is
 * sender-asserted and unverified, so a lying field is trivially craftable by
 * anyone willing to pay for one transaction. Everything here follows from
 * that:
 *
 *  - FAIL-CLOSED (§5.5). If the bytes are not a valid deflate stream, or any
 *    guard trips, serve the STORED bytes with an explicit stored-form
 *    indicator. Inspect before sending headers, and reset the response if the
 *    deterministic streaming pass ever diverges. A lying field must never
 *    crash the server.
 *  - STREAMED, RATIO-BOUNDED (§5.5). The 150:1 cap is enforced as a streamed
 *    abort so a compression bomb stops being read the moment it exceeds the
 *    ceiling, rather than being fully allocated and measured afterwards.
 *  - DERIVED FROM THE ACTION STRING, never a parsed-at-ingest column (§5.1).
 *    Shipped indexers drop unknown trailing fields at parse, so a compressed
 *    FILE mined before an indexer upgrade would be stored marker-less and
 *    served as deflated garbage forever if we trusted a column. The decoder
 *    preserves the full action string, so serve-time derivation always works.
 *  - NEVER INFLATE GATED CIPHERTEXT (§5.4). On a token-gated FILE,
 *    COMPRESSION=1 means inflate-AFTER-decrypt, client-side only. The
 *    explorer has no key and must always serve gated bytes exactly as stored.
 *
 * Vendored rather than imported from xchain-sdk: the services ship as
 * independent containers with no shared node_modules tree.
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const zlib = require('zlib');

// Vendored byte-identical from xchain-documentation/protocol/constants.js.
const COMPRESSION_CODE_DEFLATE_RAW = '1';
const COMPRESSION_MAX_RATIO = 150;

// FILE v0 field indices in the FULL action string (ACTION token included):
// FILE|0|NAME|TYPE|TITLE|MEMO|GATE_TICKER|ENCRYPTION_METHOD|KEY_HASH|GATE_MIN_AMOUNT|COMPRESSION
const GATE_TICKER_FIELD_INDEX = 6;
const COMPRESSION_FIELD_INDEX = 10;
const MANIFEST_GATE_TICKER_FIELD_INDEX = 9;
const MANIFEST_COMPRESSION_FIELD_INDEX = 13;
const INSPECTION_CACHE_MAX = 256;
const inspectionCache = new Map();

// Mirrors xchain-indexer/src/utility/action_format.js getFormatVersion after
// transaction parameters are trimmed. The services ship independently, so the
// reader keeps this small normalizer local and uses it only to select fields.
function fileFormatVersion(raw) {
    if (typeof raw === 'object' && raw !== null) return null;
    if (typeof raw === 'number' && Number.isInteger(raw) && raw <= 255) return raw;
    if (typeof raw === 'undefined') return 0;
    let format = (typeof raw === 'string') ? raw.trim() : raw;
    if (format === '') return 0;
    if (typeof format === 'string') format = format.replace(/"|'/g, '');
    const parsed = parseFloat(format);
    const numeric = !isNaN(parsed) && isFinite(format);
    const fractionalOnWire = parsed === +parsed && parsed !== (parsed | 0);
    if (numeric && !fractionalOnWire && format <= 255) return parseInt(format);
    return null;
}

function fileFieldIndex(version, legacyIndex, manifestIndex) {
    const normalized = fileFormatVersion(version);
    return normalized === 0 ? legacyIndex : (normalized === 1 ? manifestIndex : -1);
}

// Unwrap a BATCH-wrapped FILE to its own sub-command, or hand the string back
// unchanged. A FILE may legally ride inside a BATCH (protocol actions/file.md),
// and what the serve path reads is the DECODER's tx-level `data` column, so the
// stored string is then `BATCH|<v>|FILE|0|...;...` and the FILE-prefix gates
// below would read `BATCH` and pass deflated bytes through as raw.
//
// Splitting on ';' and then '|' matches BATCH dispatch, so no field of an
// on-chain-valid FILE can carry either delimiter. A sender-built BATCH may have
// several FILE sub-commands sharing one payload. The requested FILE is selected
// by its rank among the transaction's FILE actions; an unresolved rank returns
// null so the caller can serve stored form.
function extractFileSubcommand(actionString, selector) {
    if (typeof actionString !== 'string' || actionString.length === 0) return actionString;
    const parts = actionString.split('|');
    if (String(parts[0]).toUpperCase() !== 'BATCH') return actionString;
    const files = parts.slice(2).join('|').split(';').filter(command =>
        String(command.split('|')[0]).toUpperCase() === 'FILE');
    if (files.length === 0) return actionString;
    if (selector == null) return files.length === 1 ? files[0] : null;
    const ordinal = selector.fileOrdinal;
    const count = selector.fileCount;
    if (!Number.isInteger(ordinal) || ordinal < 0 || ordinal >= files.length) return null;
    if (!Number.isInteger(count) || count !== files.length) return null;
    return files[ordinal];
}

// Does this FILE v0 action string declare deflate-raw? Lenient by design:
// anything that is not exactly the known code reads as raw, so an unknown
// future code degrades safely instead of erroring.
function isCompressedAction(actionString, selector) {
    if (typeof actionString !== 'string' || actionString.length === 0) return false;
    const selected = extractFileSubcommand(actionString, selector);
    if (typeof selected !== 'string') return false;
    const parts = selected.split('|');
    if (String(parts[0]).toUpperCase() !== 'FILE') return false;
    const index = fileFieldIndex(parts[1], COMPRESSION_FIELD_INDEX, MANIFEST_COMPRESSION_FIELD_INDEX);
    return index >= 0 && parts.length > index &&
        String(parts[index]) === COMPRESSION_CODE_DEFLATE_RAW;
}

// Is this FILE token-gated? Gated bytes are ciphertext and are never inflated
// here (the client inflates after decrypting). Trim the field to match the
// indexer's action-field normalization before deciding whether it is populated.
function isGatedAction(actionString, selector) {
    if (typeof actionString !== 'string' || actionString.length === 0) return false;
    const selected = extractFileSubcommand(actionString, selector);
    if (typeof selected !== 'string') return false;
    const parts = selected.split('|');
    if (String(parts[0]).toUpperCase() !== 'FILE') return false;
    const index = fileFieldIndex(parts[1], GATE_TICKER_FIELD_INDEX, MANIFEST_GATE_TICKER_FIELD_INDEX);
    return index >= 0 && parts.length > index && String(parts[index]).trim().length > 0;
}

// The stored-form answer: the input served exactly as stored, with the reason
// it was not inflated.
function asStored(input, error) {
    return {
        bytes: input,
        inflated: false,
        storedForm: true,
        error,
        storedLength: input ? input.length : 0,
        originalLength: input ? input.length : 0
    };
}

function passthrough(input) {
    return {
        bytes: input,
        inflated: false,
        storedForm: false,
        error: null,
        storedLength: input ? input.length : 0,
        originalLength: input ? input.length : 0
    };
}

// The stored bytes as a Buffer, or null when the input cannot be one.
function normalizeStored(stored) {
    if (Buffer.isBuffer(stored)) return stored;
    // Some drivers hand back a Uint8Array or a string; normalize what we
    // safely can and degrade on anything else.
    if (stored instanceof Uint8Array) return Buffer.from(stored);
    if (typeof stored === 'string') return Buffer.from(stored, 'binary');
    return null;
}

// Stream the inflate and abort the moment the output passes `ceiling` bytes.
// Resolves exactly once, with the full output or the stored-form answer.
function inflateWithinCeiling(stored, ceiling) {
    return new Promise((resolve) => {
        const stream = zlib.createInflateRaw();
        let chunks = [];
        let total = 0;
        let settled = false;

        const finish = (result) => {
            if (settled) return;
            settled = true;
            // Drop the partial output explicitly: on the abort path it is
            // exactly the memory the guard exists to defend.
            chunks = null;
            resolve(result);
        };

        stream.on('data', (chunk) => {
            total += chunk.length;
            if (total > ceiling) {
                stream.destroy();
                return finish(asStored(stored, 'RATIO_GUARD_TRIPPED'));
            }
            if (chunks) chunks.push(chunk);
        });

        stream.on('end', () => {
            if (settled) return;
            // zlib ends cleanly with input left over; browsers refuse those bytes.
            if (stream.bytesWritten !== stored.length)
                return finish(asStored(stored, 'INVALID_DEFLATE_STREAM'));
            const bytes = Buffer.concat(chunks, total);
            finish({
                bytes,
                inflated: true,
                storedForm: false,
                error: null,
                storedLength: stored.length,
                originalLength: bytes.length
            });
        });

        // Truncated, corrupt, or simply-not-deflate bytes (a lying field).
        stream.on('error', () => finish(asStored(stored, 'INVALID_DEFLATE_STREAM')));

        stream.end(stored);
    });
}

function resolveMaxRatio(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return COMPRESSION_MAX_RATIO;
}

function outputCeiling(stored, options){
    let ceiling = Math.max(1, Math.ceil(stored.length * resolveMaxRatio(options.maxRatio)));
    if(Number.isFinite(options.maxOutputBytes))
        ceiling = Math.min(ceiling, Math.max(0, Math.floor(options.maxOutputBytes)));
    return ceiling;
}

/**
 * Inflate stored bytes, streamed and ratio-bounded. Never throws, never
 * returns partial output.
 *
 * @param {Buffer} stored
 * @param {object} [options]
 * @param {number} [options.maxRatio]
 * @returns {Promise<{bytes: Buffer, inflated: boolean, storedForm: boolean,
 *                    error: string|null, storedLength: number, originalLength: number}>}
 */
function inflateStoredBytes(stored, options = {}) {
    stored = normalizeStored(stored);
    if (stored === null) return Promise.resolve(asStored(Buffer.alloc(0), 'INVALID_INPUT'));
    if (stored.length === 0) return Promise.resolve(asStored(stored, 'EMPTY_STREAM'));
    return inflateWithinCeiling(stored, outputCeiling(stored, options));
}

function selectionFor(options){
    const hasSelector = options.fileOrdinal !== undefined || options.fileCount !== undefined;
    return hasSelector ? { fileOrdinal: options.fileOrdinal, fileCount: options.fileCount } : undefined;
}

function planServedBytes(stored, actionString, options = {}){
    if(options.gated) return passthrough(stored);
    const selected = extractFileSubcommand(actionString, selectionFor(options));
    if(selected === null && typeof actionString === 'string')
        return asStored(stored, 'AMBIGUOUS_BATCH_FILE');
    if(isGatedAction(selected) || !isCompressedAction(selected)) return passthrough(stored);
    const normalized = normalizeStored(stored);
    if(normalized === null) return asStored(Buffer.alloc(0), 'INVALID_INPUT');
    if(normalized.length === 0) return asStored(normalized, 'EMPTY_STREAM');
    return { inflate: true, stored: normalized, ceiling: outputCeiling(normalized, options) };
}

function inspectStoredInflate(stored, ceiling){
    return new Promise(resolve => {
        const inflater = zlib.createInflateRaw();
        let length = 0;
        let settled = false;
        const finish = result => {
            if(settled) return;
            settled = true;
            resolve(result);
        };
        inflater.on('data', chunk => {
            length += chunk.length;
            if(length > ceiling){
                inflater.destroy();
                finish({ ok: false, error: 'RATIO_GUARD_TRIPPED' });
            }
        });
        inflater.on('end', () => finish(inflater.bytesWritten === stored.length
            ? { ok: true, length }
            : { ok: false, error: 'INVALID_DEFLATE_STREAM' }));
        inflater.on('error', () => finish({ ok: false, error: 'INVALID_DEFLATE_STREAM' }));
        inflater.on('close', () => finish({ ok: false, error: 'INVALID_DEFLATE_STREAM' }));
        inflater.end(stored);
    });
}

function inspectionKey(stored, ceiling){
    return ceiling + ':' + crypto.createHash('sha256').update(stored).digest('hex');
}

async function inspectStoredInflateCached(stored, ceiling){
    const key = inspectionKey(stored, ceiling);
    if(inspectionCache.has(key)) return await inspectionCache.get(key);
    const pending = inspectStoredInflate(stored, ceiling);
    inspectionCache.set(key, pending);
    if(inspectionCache.size > INSPECTION_CACHE_MAX)
        inspectionCache.delete(inspectionCache.keys().next().value);
    return await pending;
}

function waitForDrain(sink){
    return new Promise((resolve, reject) => {
        const cleanup = () => {
            sink.off('drain', onDrain);
            sink.off('close', onClose);
            sink.off('error', onError);
        };
        const onDrain = () => { cleanup(); resolve(); };
        const onClose = () => { cleanup(); reject(new Error('Response closed during FILE inflate')); };
        const onError = error => { cleanup(); reject(error); };
        sink.on('drain', onDrain);
        sink.on('close', onClose);
        sink.on('error', onError);
    });
}

async function writeInflatedChunk(sink, chunk){
    if(sink.destroyed) throw new Error('Response closed during FILE inflate');
    if(sink.write(chunk) !== false) return;
    if(sink.destroyed) throw new Error('Response closed during FILE inflate');
    await waitForDrain(sink);
}

async function streamStoredInflate(stored, sink, expectedLength){
    const inflater = zlib.createInflateRaw();
    let length = 0;
    inflater.end(stored);
    try {
        for await (const chunk of inflater){
            length += chunk.length;
            if(length > expectedLength) throw new Error('Inflated FILE exceeded its inspected length');
            await writeInflatedChunk(sink, chunk);
        }
        if(length !== expectedLength) throw new Error('Inflated FILE length changed after inspection');
    } catch(error){
        inflater.destroy();
        throw error;
    }
}

/**
 * Resolve the bytes to serve for one FILE, applying every §5 rule in order.
 *
 * @param {Buffer} stored - the bytes exactly as stored on chain.
 * @param {string|null} actionString - the FULL stored action string, exactly as
 *   the decoder kept it. That is the TRANSACTION's string, so a batched FILE
 *   arrives as `BATCH|<v>|FILE|0|...` and is unwrapped by the gates.
 * @param {object} [options]
 * @param {boolean} [options.gated] - force the gated branch (the caller often
 *   already knows, because it read gated_files).
 * @param {number} [options.fileOrdinal] - rank among FILE actions in the tx.
 * @param {number} [options.fileCount] - total FILE actions in the tx.
 * @returns {Promise<{bytes, inflated, storedForm, error, storedLength, originalLength}>}
 */
async function resolveServedBytes(stored, actionString, options = {}) {
    const plan = planServedBytes(stored, actionString, options);
    if(!plan.inflate) return plan;
    return await inflateWithinCeiling(plan.stored, plan.ceiling);
}

module.exports = {
    resolveServedBytes,
    planServedBytes,
    inflateStoredBytes,
    inspectStoredInflate,
    inspectStoredInflateCached,
    streamStoredInflate,
    isCompressedAction,
    isGatedAction,
    fileFormatVersion,
    extractFileSubcommand,
    COMPRESSION_CODE_DEFLATE_RAW,
    COMPRESSION_MAX_RATIO,
    COMPRESSION_FIELD_INDEX,
    GATE_TICKER_FIELD_INDEX,
    MANIFEST_COMPRESSION_FIELD_INDEX,
    MANIFEST_GATE_TICKER_FIELD_INDEX
};
