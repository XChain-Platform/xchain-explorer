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
 *
 **********************************************************************
 *
 * XChain Explorer - tests that card and token page read a description alike
 *
 ********************************************************************/

'use strict';

const path = require('path');
const { pathToFileURL } = require('url');
const { expect } = require('chai');
const tis = require('../../../src/share/tis.js');

const web = (file) => import(pathToFileURL(path.join(__dirname, '../../../web/src', file)).href);
const rawPath = (coin, index) => '/' + coin + '/api/file/' + index + '/raw';

const DESCRIPTIONS = [
    'action:5', 'ACTION:LTC:5', ' action:5 ', 'action:5x', 'https://a.example/x.json', 'http://a.example/x.json', 'a.example/x.json;' + 'a'.repeat(64),
    'https://arweave.net/abc', 'https://arweave.net/abc/x.json', 'ar:abc', 'ipfs://Qm1', 'ipfs:Qm1', 'https://a.example/picture.png', 'just words', '', null,
    'words with x.json inside', 'https://a.example/x.json?y=1#z', 'https://a.example/page'
];
const DOCUMENTS = [
    { name: 'a', images: [{ name: 'icon', data: 'https://a.example/i.png' }, { name: 'art', data: 'https://a.example/a.png' }] },
    { name: 'a', images: [{ title: 'My ICON', data_ref: 'action:3' }, { data_ref: 'action:DOGE:4' }, { locked: true, data: 'https://a.example/l.png' }] },
    { name: 'a', images: [{ locked: true, data: 'https://a.example/l.png' }, { name: 'icon', data: 'https://a.example/i.png' }] },
    { asset: 'A', description: '<p>It&#39;s<br>Time</p>', image: 'https://a.example/s.png', image_large: 'https://a.example/l.png' },
    { asset: 'A', images: [{ type: 'large', name: 'A', data: 'https://a.example/l.png' }, { type: 'icon', name: 'icon', data: 'ipfs://Qm' }] },
    { name: 'a', images: [{ type: 'icon', size: '256x256', name: 'small', data: 'https://a.example/i.png' }, { type: 'large', name: 'icon', data: 'https://a.example/l.png' }] },
    { name: 'a', images: [{ type: 'thumb', title: 'Icon 64x64', data: 'https://a.example/i.png' }, { title: 'Iconic', data: 'https://a.example/c.png' }] },
    { name: 'a', images: [{ type: 'icon', name: 'icon', data: 'https://a.example/1.png' }, { type: 'icon', name: 'small', data: 'https://a.example/2.png' }] },
    { token: 'A', icon: 'ar:xyz', image_title: 'Big', image_large_hd: 'https://a.example/hd.png' },
    { asset: 'A', description: 'see https://a.example/in-words.jpg?x=1 now' },
    { name: 'a', images: 'no list' }, { name: 'a', images: [null, 'x', { data: '' }] }, { name: 'a' }
];

describe('share: the same rules as the token page', () => {
    it('finds the same description file', async () => {
        const { metadataUrl, isLinkedDescription, expectedHash } = await web('tis/metadataUrl.js');
        for(const description of DESCRIPTIONS){
            const page = metadataUrl(description, { rawPath, pageCoin: 'TBTC' });
            const mine = tis.documentTarget(description, 'TBTC');
            const same = mine && (mine.url || rawPath(mine.action.coin, mine.action.index));
            // The card asks https servers only; the page's relay refuses the others as well.
            expect(same, String(description)).to.equal(page && /^(\/|https:)/.test(page) ? new URL(page, 'https://x.example').href.replace('https://x.example', '') : null);
            if(mine && mine.url) expect(mine.expectedHash || null).to.equal(expectedHash(description) || null);
            if(description) expect(tis.isLinkedDescription(description), description).to.equal(isLinkedDescription(description));
        }
    });

    it('shows the same picture first', async () => {
        const { resolveTisDataRefs } = await web('tis/dataRefs.js');
        const { isLegacyTis, legacyJsonToTis } = await web('tis/legacyTis.js');
        const { pickStage } = await web('pages/token/stagePick.js');
        for(const doc of DOCUMENTS){
            const shape = isLegacyTis(doc) ? legacyJsonToTis(structuredClone(doc)) : doc;
            const { poster } = pickStage(resolveTisDataRefs(shape, { pageCoin: 'BTC', rawPath }));
            const [first] = tis.readDocument(structuredClone(doc), 'BTC').pictures;
            const mine = first ? first.url || rawPath(first.action.coin, first.action.index) : null;
            expect(mine, JSON.stringify(doc)).to.equal(poster && poster.data ? poster.data : null);
        }
    });
});
