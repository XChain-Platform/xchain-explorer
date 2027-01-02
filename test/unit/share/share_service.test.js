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
 * XChain Explorer - tests for the memory, the limits and the card addresses
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { expect } = require('chai');
const { SharePreviews } = require('../../../src/share/service.js');
const { shareSettings } = require('../../../src/share/settings.js');
const { PNG, standInHost, tokenRow, standInOutside } = require('./support/stand_ins.js');

const PICTURE = 'https://a.example/a.png';
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const cardPathOf = (tags) => tags.image.replace('https://explorer.example/icon/card', '');

let folder;
function useFolder(){
    beforeEach(() => { folder = fs.mkdtempSync(path.join(os.tmpdir(), 'share-test-')); });
    afterEach(() => { fs.rmSync(folder, { recursive: true, force: true }); });
}

function previews({ host = standInHost({ token: { ART: tokenRow('ART', { description: PICTURE }), 7: tokenRow('ART', { description: PICTURE }) } }),
    answers = { [PICTURE]: PNG }, drawCard = null, settings = {} } = {}){
    const drawn = [];
    const plainTokens = path.join(folder, 'plain.txt');
    if(!fs.existsSync(plainTokens)) fs.writeFileSync(plainTokens, '');
    const service = new SharePreviews(host, {
        indexFile: path.join(folder, 'none.html'), origin: 'https://explorer.example', drawing: true,
        cacheDir: path.join(folder, 'cards'), cacheBytes: 10 * 1024 * 1024, plainTokens, ...settings
    }, {
        outside: standInOutside(answers),
        drawCard: drawCard || (async (card) => { drawn.push(card); await sleep(10); return { bytes: Buffer.from('jpeg ' + drawn.length), picture: card.picture ? 'drawn' : 'none' }; })
    });
    return { service, drawn, host };
}

describe('share: pages and cards', () => {
    useFolder();

    it('gives a page its own words and a picture that is drawn once', async () => {
        const { service, drawn, host } = previews();
        const all = await Promise.all(Array.from({ length: 20 }, () => service.page('/BTC/token/ART')));
        const [tags] = all;
        expect(tags).to.include({ title: 'ART on Bitcoin', url: 'https://explorer.example/BTC/token/ART' });
        expect(cardPathOf(tags)).to.match(/^\/BTC\/token-7-[0-9a-f]{12}\.jpg$/);
        expect(host.reads).to.have.length(1);
        const cards = await Promise.all(Array.from({ length: 20 }, () => service.card(cardPathOf(tags), '1.1.1.1')));
        expect(new Set(cards.map(one => one.bytes.toString())).size).to.equal(1);
        expect(cards[0].short).to.equal(false);
        expect(drawn).to.have.length(1);
        expect(drawn[0].picture.equals(PNG)).to.equal(true);
        expect(drawn[0]).to.not.have.any.keys('pictures', 'tags', 'budget', 'waiting');
    });

    it('draws nothing for a made-up hash and reads its page once a minute', async () => {
        const { service, drawn, host } = previews();
        for(let n = 0; n < 50; n++){
            const answer = await service.card('/BTC/token-7-' + String(n).padStart(12, '0') + '.jpg', '1.1.1.1');
            expect(answer).to.have.property('moved').that.matches(/^\/icon\/card\/BTC\/token-7-[0-9a-f]{12}\.jpg$/);
        }
        expect(drawn).to.have.length(0);
        expect(host.reads).to.have.length(1);
    });

    it('draws a card that another server gave out', async () => {
        const one = previews();
        const tags = await one.service.page('/BTC/token/ART');
        const other = previews({ settings: { cacheDir: path.join(folder, 'other') } });
        expect((await other.service.card(cardPathOf(tags), '1.1.1.1')).bytes).to.be.instanceOf(Buffer);
        expect(other.drawn).to.have.length(1);
        expect(other.drawn[0].picture.equals(PNG)).to.equal(true);
    });
});

describe('share: pages and cards', () => {
    useFolder();

    it('limits how many unknown numbers one client may ask for', async () => {
        const { service, host } = previews();
        for(let n = 100; n < 300; n++) expect(await service.card('/BTC/token-' + n + '-000000000000.jpg', '6.6.6.6')).to.equal(null);
        expect(host.reads).to.have.length(60);
        for(let n = 300; n < 1300; n++) await service.card('/BTC/token-' + n + '-000000000000.jpg', '7.7.' + (n >> 8) + '.' + (n & 255));
        expect(host.reads).to.have.length(600);
    });

    it('gives a new address once the picture has arrived, and keeps the first card for a short time', async () => {
        const answers = { [PICTURE]: 'slow' };
        const { service, drawn } = previews({ answers });
        const first = await service.page('/BTC/token/ART');
        expect((await service.card(cardPathOf(first), '1.1.1.1')).short).to.equal(true);
        expect(drawn[0].picture).to.equal(null);
        expect((await service.card(cardPathOf(first), '1.1.1.1')).short).to.equal(true);
        expect(drawn).to.have.length(1);
        answers[PICTURE] = PNG;
        service.pages.clear();
        const second = await service.page('/BTC/token/ART');
        expect(second.image).not.to.equal(first.image);
        expect((await service.card(cardPathOf(second), '1.1.1.1')).short).to.equal(false);
    });

    it('shows the picture at the first address too when it comes before the card is asked for', async () => {
        const answers = { [PICTURE]: 'slow' };
        const { service, drawn } = previews({ answers });
        const first = service.page('/BTC/token/ART');
        first.then(() => { answers[PICTURE] = PNG; });
        const tags = await first;
        service.outside.get = async () => ({ bytes: PNG, waiting: false });
        const card = await service.card(cardPathOf(tags), '1.1.1.1');
        expect(card.short).to.equal(true);
        expect(drawn.at(-1).picture).to.satisfy(Buffer.isBuffer);
    });

    it('never takes one waiting transaction for another', async () => {
        const { service, host } = previews();
        expect(await service.card('/BTC/tx-0-000000000000.jpg', '1.1.1.1')).to.equal(null);
        expect(host.reads).to.have.length(0);
    });
});

describe('share: pages and cards', () => {
    useFolder();

    it('draws without a picture that cannot be drawn, and does not try it again', async () => {
        const seen = [];
        const { service } = previews({ drawCard: async (card) => {
            seen.push(Boolean(card.picture));
            if(card.picture) throw Object.assign(new Error('bad'), { code: 'SHARE_DRAW_FAILED' });
            return { bytes: Buffer.from('plain') };
        } });
        const tags = await service.page('/BTC/token/ART');
        expect(await service.card(cardPathOf(tags), '1.1.1.1')).to.deep.equal({ bytes: Buffer.from('plain'), short: true });
        service.pages.clear();
        await service.page('/BTC/token/ART');
        await sleep(20);
        expect(seen).to.deep.equal([true, false, false]);
    });

    it('answers the general picture when drawing fails or is too busy', async () => {
        for(const code of ['SHARE_DRAW_FAILED', 'SHARE_DRAW_BUSY']){
            const { service } = previews({ drawCard: async () => { throw Object.assign(new Error('no'), { code }); } });
            const tags = await service.page('/BTC/token/ART');
            expect(await service.card(cardPathOf(tags), '1.1.1.1')).to.equal(null);
            expect(tags.title).to.equal('ART on Bitcoin');
        }
    });

    it('leaves the picture out for a token on the list', async () => {
        fs.writeFileSync(path.join(folder, 'plain.txt'), '# remark\nBTC/ART\n');
        const { service, drawn } = previews();
        const tags = await service.page('/BTC/token/ART');
        expect((await service.card(cardPathOf(tags), '1.1.1.1')).short).to.equal(false);
        expect(drawn[0].picture).to.equal(null);
    });

    it('draws only on a server whose setting switches drawing on', () => {
        for(const value of [undefined, '', ' ', '0', 'off', 'false', 'no', 'maybe'])
            expect(shareSettings({ EXPLORER_SHARE_CARDS: value }).drawing, String(value)).to.equal(false);
        for(const value of ['1', 'on', 'true', 'YES', ' 1 '])
            expect(shareSettings({ EXPLORER_SHARE_CARDS: value }).drawing, value).to.equal(true);
    });
});

describe('share: pages and cards', () => {
    useFolder();

    it('draws nothing when drawing is switched off', async () => {
        const { service, drawn } = previews({ settings: { drawing: false } });
        const tags = await service.page('/BTC/token/ART');
        expect(tags).to.include({ title: 'ART on Bitcoin', image: 'https://xchain.io/og/site/explorer.jpg' });
        expect(await service.card('/BTC/token-7-000000000000.jpg', '1.1.1.1')).to.equal(null);
        expect(drawn).to.have.length(0);
    });

    it('answers the general tags for anything else, without a read', async () => {
        const { service, host } = previews();
        for(const asked of ['/', '/BTC', '/BTC/token', '/BTC/token/', '/XYZ/token/ART', '/btc/token/ART', '/BTC/block/1', '/BTC/action/1x', '/BTC/action/-1',
            '/BTC/tx/abc', '/BTC/address/' + 'a'.repeat(200), '/BTC/token/%zz', '/BTC/token/a%0Ab', '/BTC/token/a/b', '/BTC/token/' + 'x'.repeat(5000)])
            expect(await service.page(asked), asked).to.equal(null);
        for(const asked of ['/BTC/token-7-00000000000.jpg', '/BTC/token-07-000000000000.jpg', '/BTC/../token-7-000000000000.jpg', '/BTC/token-7-000000000000.png'])
            expect(await service.card(asked, '1.1.1.1'), asked).to.equal(null);
        expect(host.reads).to.have.length(0);
    });

    it('gives the general tags when the database fails or does not answer', async () => {
        const host = standInHost();
        host.db.doQuery = async () => { throw new Error('gone'); };
        expect(await previews({ host }).service.page('/BTC/token/ART')).to.equal(null);
    });
});
