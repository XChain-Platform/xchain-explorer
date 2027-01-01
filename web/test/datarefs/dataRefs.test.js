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

import { createRequire } from 'node:module';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import { actionRefTarget, rawFilePathRule, resolveTisDataRefs } from '../../src/tis/dataRefs.js';

const require = createRequire(import.meta.url);
const { clientSource } = require('../../../test/helpers/content-source.js');
const { extractFn } = require('../../../test/helpers/source_slice.js');

const source = clientSource();
const legacySource = [
    'isNull',
    'parseNetworkCoin',
    'networkCoin',
    'actionRefToRawPath',
    'resolveTisDataRefs',
].map((name) => extractFn(source, name, 'client source')).join('\n');

const rawPath = (coin, index) => '/' + coin + '/api/file/' + index + '/raw';
const refs = [
    'action:9',
    '  action:9  ',
    '\taction:BTC:12\n',
    ' ACTION:Doge:7 ',
    '\u00a0action:9\u00a0',
    'not-a-ref',
    'https://other/y.png',
    '   ',
    'action:',
];

function fixture() {
    const entries = refs.map((data_ref) => ({ data: 'https://x/a.png', data_ref }));
    entries.push({ data: 'https://x/no-ref.png' }, {}, null);
    return {
        title: 'parity',
        images: structuredClone(entries),
        audio: structuredClone(entries),
        video: structuredClone(entries),
        files: structuredClone(entries),
    };
}

function legacyResolve(tis, coin) {
    const context = { XC: { coin } };
    vm.runInNewContext(legacySource, context);
    return context.resolveTisDataRefs(tis);
}

describe('resolveTisDataRefs legacy parity', () => {
    for (const pageCoin of ['BTC', 'TDOGE', 'RLTC']) {
        it('matches the shipped client for ' + pageCoin, () => {
            const expected = legacyResolve(structuredClone(fixture()), pageCoin);
            const actual = resolveTisDataRefs(fixture(), { pageCoin, rawPath });
            expect(actual).toEqual(JSON.parse(JSON.stringify(expected)));
        });
    }
});

describe('resolveTisDataRefs', () => {
    it('returns a new value without changing the input', () => {
        const tis = fixture();
        const before = structuredClone(tis);
        const resolved = resolveTisDataRefs(tis, { pageCoin: 'TDOGE', rawPath });

        expect(tis).toEqual(before);
        expect(resolved).not.toBe(tis);
        expect(resolved.images).not.toBe(tis.images);
        expect(resolved.images[0]).not.toBe(tis.images[0]);
    });

    it('keeps existing data when rawPath is missing and normalizes absent data', () => {
        const tis = {
            images: [
                { data: 'https://x/old.png', data_ref: 'action:9' },
                { data_ref: 'action:BTC:12' },
            ],
        };

        expect(resolveTisDataRefs(tis, { pageCoin: 'TDOGE' })).toEqual({
            images: [
                { data: 'https://x/old.png', data_ref: 'action:9' },
                { data: '', data_ref: 'action:BTC:12' },
            ],
        });
    });
});

describe('actionRefTarget', () => {
    it('maps the named or page chain onto the page network', () => {
        expect(actionRefTarget('action:ltc:7', 'TDOGE')).toEqual({ coin: 'TLTC', index: '7' });
        expect(actionRefTarget(' action:9 ', 'RLTC')).toEqual({ coin: 'RLTC', index: '9' });
    });

    it.each(['action:XCP:1', 'action:1.5', 'action:-1', 1])('refuses %s', (ref) => {
        expect(actionRefTarget(ref, 'BTC')).toBeNull();
    });
});

describe('rawFilePathRule', () => {
    it('accepts only exact generated paths with an ASCII decimal index', () => {
        const calls = [];
        const allows = rawFilePathRule((coin, index) => {
            calls.push([coin, index]);
            return rawPath(coin, index);
        }, ['TBTC']);

        expect(calls).toEqual([['TBTC', 'FILEINDEX']]);
        expect(allows('/TBTC/api/file/7/raw')).toBe(true);
        for (const value of [
            '/TBTC/api/file/7x/raw',
            '/TBTC/api/file//raw',
            '/XBTC/api/file/7/raw',
            '/TBTC/api/file/7/raw?x=1',
            7,
        ]) {
            expect(allows(value)).toBe(false);
        }
        expect(calls).toEqual([['TBTC', 'FILEINDEX']]);
    });

    it('rejects every value for an unusable builder', () => {
        expect(rawFilePathRule(null, ['TBTC'])('/TBTC/api/file/7/raw')).toBe(false);
        expect(rawFilePathRule(() => 'missing marker', ['TBTC'])('/TBTC/api/file/7/raw')).toBe(false);
        expect(rawFilePathRule((_coin, index) => index + index, ['TBTC'])('77')).toBe(false);
    });
});
