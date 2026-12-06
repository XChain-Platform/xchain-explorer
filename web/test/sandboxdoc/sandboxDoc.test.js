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
 **********************************************************************/

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import {
    buildSandboxedContentDoc,
    customContentHeightToApply,
    FRAME_SANDBOX,
    heightFromMessage,
    MAX_HEIGHT,
    MAX_RESIZES,
    MIN_HEIGHT
} from '../../src/tis/sandboxDoc.js';

const require = createRequire(import.meta.url);
const { extractFn } = require('../../../test/helpers/source_slice.js');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const MEDIA = readFileSync(resolve(ROOT, 'src/content/js/xchain/token_media.js'), 'utf8');

function legacyHelpers(){
    const context = vm.createContext({ isFinite });
    const program = [
        'var CUSTOM_CONTENT_MIN_HEIGHT=50,CUSTOM_CONTENT_MAX_HEIGHT=20000,CUSTOM_CONTENT_MAX_RESIZES=25;',
        extractFn(MEDIA, 'buildSandboxedContentDoc', 'token_media.js'),
        extractFn(MEDIA, 'customContentHeightToApply', 'token_media.js'),
        '({ buildSandboxedContentDoc, customContentHeightToApply })'
    ].join('\n');
    return vm.runInContext(program, context);
}

describe('sandbox document legacy parity', () => {
    it.each([
        ['markup', '<p>x</p>'],
        ['empty input', ''],
        ['number input', 7]
    ])('builds the same document for %s', (_label, html) => {
        expect(buildSandboxedContentDoc(html)).toBe(legacyHelpers().buildSandboxedContentDoc(html));
    });

    it('applies the same height sequence and state changes', () => {
        const legacy = legacyHelpers();
        const reports = [
            40, 300, 300.4, 301, 25000, NaN, '90',
            ...Array.from({ length: 30 }, (_, index) => index % 2 ? 700 : 600)
        ];
        const currentState = { height: null, applied: 0 };
        const legacyState = { height: null, applied: 0 };

        const currentAnswers = reports.map((reported) => customContentHeightToApply(currentState, reported));
        const legacyAnswers = reports.map((reported) => legacy.customContentHeightToApply(legacyState, reported));

        expect(currentAnswers).toEqual(legacyAnswers);
        expect(currentState).toEqual(legacyState);
    });
});

describe('sandbox document framing', () => {
    it('uses an opaque-origin sandbox', () => {
        expect(FRAME_SANDBOX).toBe('allow-scripts allow-popups allow-forms allow-modals allow-presentation');
        expect(FRAME_SANDBOX).not.toContain('allow-same-origin');
    });

    it('exports the legacy height limits', () => {
        expect({ MIN_HEIGHT, MAX_HEIGHT, MAX_RESIZES }).toEqual({
            MIN_HEIGHT: 50,
            MAX_HEIGHT: 20000,
            MAX_RESIZES: 25
        });
    });

    it('accepts only height messages from its frame', () => {
        const frameWindow = {};
        expect(heightFromMessage({ source: {}, data: { type: 'xchain-iframe-height', height: 400 } }, frameWindow)).toBeNull();
        expect(heightFromMessage({ source: frameWindow, data: null }, frameWindow)).toBeNull();
        expect(heightFromMessage({ source: frameWindow, data: { type: 'wrong', height: 400 } }, frameWindow)).toBeNull();
        expect(heightFromMessage({ source: frameWindow, data: { type: 'xchain-iframe-height', height: 400 } }, frameWindow)).toBe(400);
    });
});
