'use strict';

// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const { expect, iconSuite, loadIconDownloader, makeExplorer, makeStubs, sinon } = require('./helpers.js');
const { resolveDescriptionToSource } = require('../../../../../src/icons/resolver.js');

{
    function makeDownloader(stubs, explorer) {
        const IconDownloader = loadIconDownloader(stubs);
        return new IconDownloader(explorer || makeExplorer());
    }

    iconSuite('_fetchSourceBytes(): selected metadata image URLs', function () {
        it('preserves semicolons in an image URL selected from a document', async function () {
            const imageUrl = 'https://example.com/icon.png?variant=blue;signature=abc';
            const stubs = makeStubs({
                selectIconUrlFromCip25Json: sinon.stub().returns(imageUrl),
                resolveDescriptionToSource: sinon.stub().callsFake(resolveDescriptionToSource),
            });
            stubs.axiosStub.get.onFirstCall().resolves({
                status: 200, headers: { 'content-type': 'application/json' }, data: Buffer.from('{}'),
            }).onSecondCall().resolves({
                status: 200, headers: { 'content-type': 'image/png' }, data: Buffer.from('IMAGE'),
            });

            await makeDownloader(stubs).fetchSourceBytes(
                { scheme: 'json_url', url: 'https://example.com/meta.json' }, 2);

            expect(stubs.axiosStub.get.secondCall.args[0]).to.equal(imageUrl);
        });

        it('preserves semicolons in an image URL selected from an on-chain document', async function () {
            const imageUrl = 'https://example.com/icon.png?variant=blue;signature=abc';
            const stubs = makeStubs({
                selectIconUrlFromCip25Json: sinon.stub().returns(imageUrl),
                resolveDescriptionToSource: sinon.stub().callsFake(resolveDescriptionToSource),
            });
            const explorer = makeExplorer();
            explorer.db.getGatedFileRaw = sinon.stub().resolves([]);
            explorer.db.getFileRaw = sinon.stub().resolves({
                raw_data: Buffer.from('{}'), data: 'FILE|0|x', type: 'application/json',
            });

            await makeDownloader(stubs, explorer).fetchSourceBytes(
                { scheme: 'action', coin: null, index: '7' }, 2,
                { coin: 'BTC', network: 'mainnet', poolKey: 'BTC' });

            expect(stubs.axiosStub.get.firstCall.args[0]).to.equal(imageUrl);
        });

        it('keeps an Arweave selection in the document lane with its full URL', async function () {
            const imageUrl = 'https://arweave.net/abc?variant=blue;signature=abc';
            const stubs = makeStubs({
                selectIconUrlFromCip25Json: sinon.stub().returns(imageUrl),
                resolveDescriptionToSource: sinon.stub().callsFake(resolveDescriptionToSource),
            });
            stubs.axiosStub.get.onFirstCall().resolves({
                status: 200, headers: { 'content-type': 'application/json' }, data: Buffer.from('{}'),
            }).onSecondCall().resolves({
                status: 200, headers: { 'content-type': 'application/octet-stream' }, data: Buffer.from('IMAGE'),
            });

            const result = await makeDownloader(stubs).fetchSourceBytes(
                { scheme: 'json_url', url: 'https://example.com/meta.json' }, 2);

            expect(result.toString()).to.equal('IMAGE');
            expect(stubs.axiosStub.get.secondCall.args[0]).to.equal(imageUrl);
        });

        it('keeps an Imgur selection in the direct image lane', async function () {
            const imageUrl = 'https://imgur.com/abc123';
            const stubs = makeStubs({
                selectIconUrlFromCip25Json: sinon.stub().returns(imageUrl),
                resolveDescriptionToSource: sinon.stub().callsFake(resolveDescriptionToSource),
            });
            stubs.axiosStub.get.onFirstCall().resolves({
                status: 200, headers: { 'content-type': 'application/json' }, data: Buffer.from('{}'),
            }).onSecondCall().resolves({
                status: 200, headers: { 'content-type': 'image/png' }, data: Buffer.from('IMAGE'),
            });

            await makeDownloader(stubs).fetchSourceBytes(
                { scheme: 'json_url', url: 'https://example.com/meta.json' }, 2);

            expect(stubs.axiosStub.get.secondCall.args[0]).to.equal('https://i.imgur.com/abc123');
        });

        it('keeps a JSON selection in the recursive document lane', async function () {
            const nestedUrl = 'https://example.com/nested.json';
            const imageUrl = 'https://example.com/icon.png';
            const stubs = makeStubs({
                selectIconUrlFromCip25Json: sinon.stub().onFirstCall().returns(nestedUrl).onSecondCall().returns(imageUrl),
                resolveDescriptionToSource: sinon.stub().callsFake(resolveDescriptionToSource),
            });
            stubs.axiosStub.get.onFirstCall().resolves({
                status: 200, headers: { 'content-type': 'application/json' }, data: Buffer.from('{}'),
            }).onSecondCall().resolves({
                status: 200, headers: { 'content-type': 'application/json' }, data: Buffer.from('{}'),
            }).onThirdCall().resolves({
                status: 200, headers: { 'content-type': 'image/png' }, data: Buffer.from('IMAGE'),
            });

            const result = await makeDownloader(stubs).fetchSourceBytes(
                { scheme: 'json_url', url: 'https://example.com/meta.json' }, 3);

            expect(result.toString()).to.equal('IMAGE');
            expect(stubs.axiosStub.get.secondCall.args[0]).to.equal(nestedUrl);
            expect(stubs.axiosStub.get.thirdCall.args[0]).to.equal(imageUrl);
        });
    });
}
