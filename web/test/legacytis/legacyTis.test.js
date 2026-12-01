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

import vm from 'node:vm';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { isLegacyTis, legacyJsonToTis, stripHtml } from '../../src/tis/legacyTis.js';

const require = createRequire(import.meta.url);
const clientSource = require('../../../test/helpers/content-source.js').clientSource;
const sliceFunction = require('../../../test/helpers/source_slice.js').extractFn;
const client = clientSource();
const extractFn = (name) => sliceFunction(client, name, 'client source');
const context = vm.createContext({ console: { log(){} }, XC: { debug: false } });

vm.runInContext(
    [
        'isNull', 'stripHtml', 'tokenLegacy_isLegacy', 'tokenLegacy_mapDetails',
        'tokenLegacy_mapMedia', 'tokenLegacy_addDescriptionUrls', 'tokenLegacy_finalize',
        'legacyJsonToXChainTIS'
    ].map(extractFn).join('\n'),
    context
);

const oldLegacyJsonToTis = context.legacyJsonToXChainTIS;
const oldIsLegacyTis = context.tokenLegacy_isLegacy;
const deepCopy = (value) => JSON.parse(JSON.stringify(value));

function obeyJson(){
    return {
        name: 'YOU ARE NOW CONSUMING',
        title: 'CONSUME / OBEY / FREE WILL SOLD SEPARATELY',
        description: 'desire installed.',
        image: 'https://example.test/hypnosis-icon.png',
        image_large: 'https://example.test/CONSUME-OBEY-0.gif',
        images: [
            {
                data: 'https://example.test/hypnosis-icon.png',
                name: 'hypnosis-icon.png',
                type: 'image/png',
                title: 'CONSUME token icon'
            }
        ],
        audio: [
            {
                data: 'https://example.test/BADGUY.mp3',
                name: 'BADGUY.mp3',
                type: 'audio/mpeg',
                title: 'BAD GUY audio layer'
            }
        ],
        video: [
            {
                data: 'https://example.test/grandma.mp4',
                name: 'grandma.mp4',
                type: 'video/mp4',
                title: 'GRANDMA video layer'
            }
        ]
    };
}

function nativeJson(){
    return {
        tick: 'OBEY',
        name: 'YOU ARE NOW CONSUMING',
        title: 'UNDECLARED WORK TITLE',
        images: [
            {
                type: 'large',
                data: 'https://example.test/cover.gif',
                name: 'cover.gif',
                title: 'The Cover'
            }
        ],
        audio: [
            {
                type: 'mp3',
                data: 'https://example.test/BADGUY.mp3',
                name: 'BADGUY.mp3',
                title: 'BAD GUY audio layer'
            }
        ]
    };
}

const parityInputs = [
    obeyJson(),
    nativeJson(),
    { icon: 'https://example.test/icon.png' },
    { image: 'ipfs://bafy-image' },
    { image: 'ar:arweave-image' },
    {
        image_large: 'https://example.test/large.png',
        image_large_hd: 'https://example.test/large-hd.png',
        image_title: 'Large image'
    },
    {
        contacts: [{ type: 'existing', data: 'contact' }],
        contact_address_line_1: '1 Main St',
        contact_address_line_2: 'Suite 2',
        contact_city: 'Exampleville',
        contact_state_province: 'CA',
        contact_postal_code: '90000',
        contact_country: 'US',
        contact_email1: 'first@example.test',
        contact_email2: 'second@example.test',
        contact_phone: '+1-555-0100',
        contact_fax: '+1-555-0101',
        website_alternate1: 'https://alternate1.example.test',
        website_alternate2: 'https://alternate2.example.test',
        categories: [{ type: 'existing', data: 'category' }],
        category: 'main',
        subcategory: 'sub',
        category_custom: 'custom',
        social: [{ type: 'existing', data: 'social' }],
        website_social_facebook: 'https://facebook.example.test',
        website_social_github: 'https://github.example.test',
        website_social_twitter: 'https://twitter.example.test',
        website_social_reddit: 'https://reddit.example.test',
        website_social_linkedin: 'https://linkedin.example.test'
    },
    {
        audio: 'https://example.test/sound.mp3',
        video: 'https://example.test/movie.mp4'
    },
    {
        description: '<b>Look</b> https://example.test/cover.jpg https://example.test/song.mp3 https://example.test/movie.mp4'
    },
    { html: '<p>Preserved HTML</p>' },
    {},
    null
];

describe('legacy TIS parity', () => {
    parityInputs.forEach((input, index) => {
        it(`matches the legacy conversion for fixture ${index + 1}`, () => {
            expect(legacyJsonToTis(deepCopy(input))).toEqual(oldLegacyJsonToTis(deepCopy(input)));
        });

        it(`matches legacy detection for fixture ${index + 1}`, () => {
            expect(isLegacyTis(deepCopy(input))).toBe(oldIsLegacyTis(deepCopy(input)));
        });
    });
});

describe('legacy TIS direct behavior', () => {
    it('does not change its input', () => {
        const input = {
            icon: 'ipfs://bafy-icon',
            images: [{ type: 'large', data: 'ar:large-image' }],
            contacts: [{ type: 'email', data: 'existing@example.test' }],
            contact_email1: 'new@example.test',
            categories: [{ type: 'main', data: 'existing' }],
            category_custom: 'new',
            social: [{ type: 'github', data: 'existing' }],
            website_social_reddit: 'https://reddit.example.test'
        };
        const before = deepCopy(input);

        legacyJsonToTis(input);

        expect(input).toEqual(before);
    });

    it('strips nested tag fragments to a fixpoint', () => {
        const text = stripHtml('<scr<b></b>ipt>x');
        expect(text).not.toContain('<');
    });
});
