/*********************************************************************
 * Copyright © 2025-2026 Dankest, LLC
 * SPDX-License-Identifier: AGPL-3.0-or-later
 ********************************************************************/

'use strict';

const { expect, renderPage, BUNDLE, BUNDLE_SECTIONS, V1 } = require('../../content_client_anchor_detail.test.js');

const ROOT = 'ab'.repeat(32);
const FORM2 = Object.assign({}, BUNDLE, {
    version: 3,
    network: 'mainnet', block_index_doge: 7000000,
    sections: BUNDLE_SECTIONS.map(function(row){ return Object.assign({}, row, { network: 'mainnet' }); }).concat([{
        section_index: 3, chain: null, network: 'mainnet', match_batch_seq: 9,
        match_count: 2, row_root: ROOT, row_count: 5, status: 'valid'
    }])
});

describe('anchor detail: archive form 2', function(){
    it('adds the row root, count and rows link only for form 2', function(){
        const $ = renderPage(FORM2);
        const text = $('#anchor-archive-payload').text();
        expect(text).to.include('Row Root');
        expect(text).to.include('Row Count');
        expect($('#anchor-archive-payload .anchor-rows-link a').attr('href'))
            .to.equal('/RDOGE/anchor_rows/mainnet/' + ROOT);
        expect(text).not.to.include('Batch CRC32');
        expect($('#anchor-archive-payload .anchor-chunks-table')).to.have.length(0);
    });

    it('leaves the legacy archive fields and chunk list unchanged', function(){
        const $ = renderPage(V1);
        const text = $('#anchor-archive-payload').text();
        expect(text).to.include('Batch CRC32');
        expect(text).to.include('Archive Size');
        expect($('#anchor-archive-payload .anchor-chunks-table')).to.have.length(1);
        expect(text).not.to.include('Row Root');
    });
});
