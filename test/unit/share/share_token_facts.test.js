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
 * XChain Explorer - tests for what a token card says and where its picture is
 *
 ********************************************************************/

'use strict';

const crypto = require('crypto');
const { expect } = require('chai');
const token = require('../../../src/share/facts/token.js');
const { MAX_READS } = require('../../../src/share/budget.js');
const { PNG, standInHost, tokenRow, plainFile, standInOutside } = require('./support/stand_ins.js');

const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const json = (doc) => Buffer.from(JSON.stringify(doc));

async function cardWithPicture(host, outside = standInOutside()){
    const card = await token.read(host, 'BTC', 'ART', { outside });
    for(const picture of card.pictures){
        const loaded = await token.loadPicture(host, picture, { outside, budget: card.budget });
        if(loaded.bytes) return { card, picture, loaded };
    }
    return { card, picture: null, loaded: null };
}

// One FILE in so many parts of 100 bytes each.
function inParts(count){
    const bytes = Buffer.concat([PNG, Buffer.alloc(count * 100 - PNG.length, 3)]);
    const stored = { manifest: { bytes: Buffer.alloc(0), data: 'FILE|1|' + sha256(bytes) + '|' + count } };
    const rows = Array.from({ length: count }, (_, position) => {
        const part = bytes.subarray(position * 100, position * 100 + 100);
        stored['part' + position] = { bytes: part, data: 'FILE|2' };
        return { file_index: 9, file_tx_hash: 'manifest', gated: 0, manifest_action_index: 9, manifest_status: 'valid', file_hash: sha256(bytes),
            total_parts: count, total_bytes: bytes.length, parts_received: null, completion_result: 'complete', manifest_tx_hash: 'manifest',
            manifest_block_index: 1, position, part_action_index: 10 + position, part_block_index: 1, part_tx_hash: 'part' + position,
            byte_length: 100, part_digest: sha256(part) };
    });
    return { bytes, stored, rows };
}

describe('share: token facts', () => {
    it('says name, supply and lock, and answers null for a name the chain spells otherwise', async () => {
        const host = standInHost({ token: { ART: tokenRow('ART', { supply: '2100000', max_supply: '21000000', lock_max_supply: 0, description: 'Plain words' }), art: tokenRow('ART') } });
        const card = await token.read(host, 'BTC', 'ART', { outside: standInOutside() });
        expect(card).to.include({ kind: 'token', number: '7', coin: 'BTC', network: 'mainnet', chainName: 'Bitcoin', title: 'ART', description: 'Plain words', pictureTick: 'ART' });
        expect(card.facts).to.deep.equal([{ label: 'Supply', value: '2,100,000' }, { label: 'Max supply', value: '21,000,000', lock: false }]);
        expect(await token.read(host, 'BTC', 'art', { outside: standInOutside() })).to.equal(null);
        expect(await token.read(host, 'XYZ', 'ART', { outside: standInOutside() })).to.equal(null);
    });

    it('names a test network in the tags', async () => {
        const host = standInHost({ token: { ART: tokenRow('ART') } });
        expect((await token.read(host, 'TBTC', 'ART', { outside: standInOutside() })).tags.title).to.equal('ART on Bitcoin testnet');
    });

    it('takes the picture of a document on the chain within four reads', async () => {
        const host = standInHost({
            token: { ART: tokenRow('ART', { description: 'action:5', doc_index: 5, doc_hash: 'doc' }) },
            files: { 6: plainFile('pic') },
            stored: { doc: { bytes: json({ name: 'Art', description: 'Mine', images: [{ data_ref: 'action:6' }] }) }, pic: { bytes: PNG } }
        });
        const { card, picture, loaded } = await cardWithPicture(host);
        expect(card.description).to.equal('Mine');
        expect(picture.ref).to.equal('file:BTC:6');
        expect(loaded.type).to.equal('image/png');
        expect(host.reads).to.have.length(MAX_READS);
    });

    it('costs the same reads for a file in 2 parts as in 200', async () => {
        const counts = [];
        for(const count of [2, 200]){
            const file = inParts(count);
            const host = standInHost({ token: { ART: tokenRow('ART', { description: 'action:9', doc_index: 9, doc_hash: 'manifest' }) }, files: { 9: file.rows }, stored: file.stored });
            const { loaded, picture } = await cardWithPicture(host);
            expect(loaded.bytes.equals(file.bytes)).to.equal(true);
            expect(picture.ref).to.match(/^sha256:/);
            counts.push(host.reads.length);
        }
        expect(counts[0]).to.equal(counts[1]).and.to.be.at.most(MAX_READS);
    });
});

describe('share: token facts', () => {
    it('writes what the picture says: the supply, and the maximum with its lock', async () => {
        const saying = async (row) => (await token.read(standInHost({ token: { ART: tokenRow('ART', row) } }), 'BTC', 'ART', { outside: standInOutside() })).tags;
        const numbers = { supply: '78091000.00000000', max_supply: '100000000.00000000', decimals: 8 };
        for(const [row, sentence] of [
            [{ ...numbers, lock_max_supply: 1 }, 'Supply 78,091,000. Max supply 100,000,000, locked.'],
            [{ ...numbers, lock_max_supply: 0 }, 'Supply 78,091,000. Max supply 100,000,000, unlocked.'],
            [{ supply: '1000', max_supply: '0', lock_max_supply: 0 }, 'Supply 1,000, unlocked.'],
            [{ supply: '1000', max_supply: null, lock_max_supply: 1 }, 'Supply 1,000, locked.']
        ]){
            expect((await saying(row)).description).to.equal('A token on Bitcoin. ' + sentence);
            expect((await saying(row)).alt).to.equal('ART, a token on Bitcoin. ' + sentence);
            expect((await saying({ ...row, description: 'Plain words' })).description).to.equal('Plain words · ' + sentence);
        }
    });

    it('shortens the words and never the numbers when both do not fit', async () => {
        const most = '9'.repeat(42) + '.' + '9'.repeat(18);
        const grouped = Array(14).fill('999').join(',') + '.' + '9'.repeat(18);
        for(const [amount, shown] of [['999999999999', '999,999,999,999'], [most, grouped]]){
            const host = standInHost({ token: { ART: tokenRow('ART', { supply: amount, max_supply: amount, lock_max_supply: 0, description: 'W'.repeat(240) }) } });
            const { description } = (await token.read(host, 'BTC', 'ART', { outside: standInOutside() })).tags;
            expect(description).to.match(/^W{50,}… · Supply /);
            expect(description.endsWith(` · Supply ${shown}. Max supply ${shown}, unlocked.`)).to.equal(true);
            expect(description.length).to.be.at.most(260);
        }
    });
});

describe('share: token facts', () => {
    it('costs at most four reads however many pictures a document names', async () => {
        for(const count of [1, 200]){
            const images = Array.from({ length: count }, (_, n) => ({ data_ref: 'action:' + (100 + n) }));
            const host = standInHost({ token: { ART: tokenRow('ART', { description: 'action:5', doc_index: 5, doc_hash: 'doc' }) }, stored: { doc: { bytes: json({ name: 'x', images }) } } });
            const { card } = await cardWithPicture(host);
            expect(card.pictures.length).to.be.at.most(3);
            expect(host.reads.length).to.be.at.most(MAX_READS);
        }
    });

    it('leaves out a locked file, a broken part, a web page and a drawing with code', async () => {
        const broken = inParts(3);
        broken.stored.part1.bytes = Buffer.alloc(100, 9);
        const cases = {
            locked: { files: { 9: plainFile('pic', { gated: 1 }) }, stored: { pic: { bytes: PNG } } },
            broken: { files: { 9: broken.rows }, stored: broken.stored },
            html:   { files: { 9: plainFile('pic') }, stored: { pic: { bytes: Buffer.from('<!doctype html><script>alert(1)</script>') } } },
            svg:    { files: { 9: plainFile('pic') }, stored: { pic: { bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>') } } }
        };
        for(const [name, world] of Object.entries(cases)){
            const host = standInHost({ token: { ART: tokenRow('ART', { linked_picture: 9 }) }, ...world });
            expect((await cardWithPicture(host)).loaded, name).to.equal(null);
        }
    });

    it('takes a linked file last', async () => {
        const host = standInHost({ token: { ART: tokenRow('ART', { description: 'https://i.example/a.png', linked_picture: 9 }) }, files: { 9: plainFile('pic') }, stored: { pic: { bytes: PNG } } });
        const card = await token.read(host, 'BTC', 'ART', { outside: standInOutside() });
        expect(card.pictures.map(one => one.ref)).to.deep.equal(['url:https://i.example/a.png', 'file:BTC:9']);
        expect((await cardWithPicture(host)).picture.ref).to.equal('file:BTC:9');
    });
});

describe('share: token facts', () => {
    it('says that it waits while the description file is on its way', async () => {
        const host = standInHost({ token: { ART: tokenRow('ART', { description: 'https://i.example/a.json' }) } });
        const card = await token.read(host, 'BTC', 'ART', { outside: standInOutside({ 'https://i.example/a.json': 'slow' }) });
        expect(card).to.include({ waiting: true, description: null });
    });

    it('ignores a description file whose hash is another one', async () => {
        const address = 'https://i.example/a.json';
        const doc = json({ name: 'x', description: 'Right' });
        for(const [hash, words] of [[sha256(doc), 'Right'], ['0'.repeat(64), null]]){
            const host = standInHost({ token: { ART: tokenRow('ART', { description: address + ';' + hash }) } });
            expect((await token.read(host, 'BTC', 'ART', { outside: standInOutside({ [address]: doc }) })).description).to.equal(words);
        }
    });

    it('keeps 10,000 characters, tags, line breaks and direction marks out of the card', async () => {
        const words = '<b>"Hi"</b>\n\n\u202Eevil\u202C <script>x</script>' + 'W'.repeat(10000);
        const host = standInHost({ token: { ART: tokenRow('ART', { description: 'action:5', doc_index: 5, doc_hash: 'doc' }) }, stored: { doc: { bytes: json({ name: 'x', description: words }) } } });
        const card = await token.read(host, 'BTC', 'ART', { outside: standInOutside() });
        expect(Array.from(card.description).length).to.be.at.most(300);
        expect(card.description).to.match(/^"Hi" evil xW+…$/);
        expect(card.tags.description.length).to.be.at.most(260);
        expect(card.tags.description).not.to.match(/[\n\u202a-\u202e]/);
    });
});
