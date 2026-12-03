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
 * XChain Explorer - public configs response credential redaction
 ********************************************************************/

'use strict';

const REDACTED = '[redacted]';
const TRUNCATED = '[truncated]';
const MAX_DEPTH = 8;
const SECRET_PARAM_RE = /(pass(word|phrase|wd)?|secret|token|api[_-]?key|apikey|auth|credential|wif|priv(ate)?[_-]?key|mnemonic|seed|cookie|session)/i;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSecretParamName(name){
    return SECRET_PARAM_RE.test(String(name === undefined || name === null ? '' : name));
}

function redactStringValue(value, state){
    const trimmed = value.trim();
    if(trimmed.charAt(0) !== '{' && trimmed.charAt(0) !== '[') return value;
    let parsed;
    try { parsed = JSON.parse(trimmed); } catch(_) { return value; }
    if(parsed === null || typeof parsed !== 'object') return value;
    const before = state.changed;
    const redacted = redactNode(parsed, 1, state);
    return state.changed === before ? value : JSON.stringify(redacted);
}

function redactNode(node, depth, state){
    if(node === null || typeof node !== 'object') return node;
    if(depth > MAX_DEPTH){
        state.changed++;
        return TRUNCATED;
    }
    if(Array.isArray(node)) return node.map(value => redactNode(value, depth + 1, state));
    const out = Object.create(null);
    for(const key of Object.keys(node)){
        const value = node[key];
        if(isSecretParamName(key) || UNSAFE_KEYS.has(key)){
            out[key] = REDACTED;
            state.changed++;
        } else if(typeof value === 'string') {
            out[key] = redactStringValue(value, state);
        } else {
            out[key] = redactNode(value, depth + 1, state);
        }
    }
    return out;
}

function redactConfigValue(paramName, paramValue){
    if(isSecretParamName(paramName)) return REDACTED;
    if(typeof paramValue !== 'string') return paramValue;
    return redactStringValue(paramValue, { changed: 0 });
}

module.exports = { REDACTED, TRUNCATED, SECRET_PARAM_RE, isSecretParamName, redactConfigValue };
