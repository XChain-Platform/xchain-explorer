/*********************************************************************
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

// Legacy anchors must render byte-for-byte as they did before archive form 2 reached the
// detail page. The digests in legacy_html_golden.json were captured by rendering these same
// fixtures through the renderer as it stood before the form-2 fields were added; a change
// that touches any legacy anchor's markup changes a digest and fails here.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { expect, renderPage, V1, V5, BUNDLE, BUNDLE_SECTIONS, LEGACY_TESTNET_BUNDLE } = require('../../content_client_anchor_detail.test.js');

const GOLDEN_PATH = path.join(__dirname, 'legacy_html_golden.json');

// A v3 bundle whose archive section is the chunked form: the closest legacy neighbour of the
// form-2 fixture, so the archive panel branch the new code sits in is covered.
const V3_CHUNKED = Object.assign({}, BUNDLE, {
    version: 3,
    network: 'mainnet', block_index_doge: 7000000,
    sections: BUNDLE_SECTIONS.map(function(row){ return Object.assign({}, row, { network: 'mainnet' }); }).concat([{
        section_index: 3, chain: null, network: 'mainnet', match_batch_seq: 9,
        match_count: 2, batch_crc32: 'cafebabe', total_chunks: 3, chunk_index: 0,
        archive_b64_length: 2048, status: 'valid'
    }])
});

const LEGACY_FIXTURES = { V1, V5, BUNDLE, LEGACY_TESTNET_BUNDLE, V3_CHUNKED };

function legacyDigests() {
    const out = {};
    Object.keys(LEGACY_FIXTURES).forEach(function(name){
        const html = renderPage(LEGACY_FIXTURES[name])('body').html();
        out[name] = { length: html.length, sha256: crypto.createHash('sha256').update(html).digest('hex') };
    });
    return out;
}

describe('anchor detail: legacy anchors render unchanged', function(){
    const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
    const now = legacyDigests();

    Object.keys(LEGACY_FIXTURES).forEach(function(name){
        it(name + ' renders identical page HTML to the pre-form-2 renderer', function(){
            expect(golden[name], 'golden digest for ' + name).to.be.an('object');
            expect(now[name]).to.deep.equal(golden[name]);
        });
    });

    it('a form-2 archive section changes the page, so the digests are not vacuous', function(){
        const form2 = Object.assign({}, V3_CHUNKED, {
            sections: V3_CHUNKED.sections.slice(0, 3).concat([{
                section_index: 3, chain: null, network: 'mainnet', match_batch_seq: 9,
                match_count: 2, row_root: 'ab'.repeat(32), row_count: 5, status: 'valid'
            }])
        });
        const html = renderPage(form2)('body').html();
        const sha = crypto.createHash('sha256').update(html).digest('hex');
        expect(sha).to.not.equal(golden.V3_CHUNKED.sha256);
    });
});

module.exports = { legacyDigests };
