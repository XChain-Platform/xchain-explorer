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

const sinon = require('sinon');
const { expect } = require('chai');
const relay = require('../../../../src/explorer/relay.js');
const { mockRes } = require('../../../fixtures/mock-query-args.js');

describe('relayContent native PNG encoding', function () {
    afterEach(function () { sinon.restore(); });

    it('encodes ArrayBuffer and Buffer bodies without the per-byte btoa path', async function () {
        const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
        const bodies = [bytes, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)];
        const axios = { get: sinon.stub() };
        relay.useHostBindings({ axios, dns: { lookup() {} } });
        sinon.stub(global, 'btoa').throws(new Error('per-byte encoder reached'));
        const explorer = { util: { isNull: (value) => value == null }, ssrfSafeLookup() {} };

        for(const body of bodies){
            axios.get.resolves({ data: body });
            const res = mockRes();
            const sent = await relay.methods.relayContent.call(
                explorer, new URL('https://relay.invalid/image.png'), res);
            expect(sent).to.equal(true);
            expect(res._body).to.equal(bytes.toString('base64'));
        }
    });
});
