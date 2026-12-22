/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 ********************************************************************/

function anchorRowsEsc(value){
    return $('<div>').text(value == null ? '' : String(value)).html();
}

function anchorRowsField(label, value){
    return '<tr><th class="text-muted fw-normal" style="width:12rem;">' + anchorRowsEsc(label)
        + '</th><td>' + value + '</td></tr>';
}

function renderAnchorRowsSummary(batch, coin){
    let b = batch || {};
    let tx = b.anchor_txid == null ? '-' : formatLink('/' + coin + '/anchor/' + encodeURIComponent(b.anchor_txid), b.anchor_txid);
    let html = anchorRowsField('Network', anchorRowsEsc(b.network));
    html += anchorRowsField('Row Root', '<span class="font-monospace small text-break">' + anchorRowsEsc(b.row_root) + '</span>');
    html += anchorRowsField('Row Count', anchorRowsEsc(b.row_count));
    html += anchorRowsField('Match Count', anchorRowsEsc(b.match_count));
    html += anchorRowsField('Batch Seq', anchorRowsEsc(b.batch_seq));
    html += anchorRowsField('Anchor', tx);
    return html;
}

function anchorRowsTableRows(payload, coin){
    let batch = payload && payload.batch ? payload.batch : {};
    let rows = payload && Array.isArray(payload.rows) ? payload.rows : [];
    return rows.map(function(row){
        let proof = '/' + coin + '/api/proof/anchor-row/' + encodeURIComponent(batch.network)
            + '/' + encodeURIComponent(batch.row_root) + '/' + encodeURIComponent(row.leaf_index);
        return '<tr class="anchor-row"><td>' + anchorRowsEsc(row.leaf_index) + '</td><td>'
            + anchorRowsEsc(row.kind) + '</td><td class="font-monospace small text-break">'
            + anchorRowsEsc(row.row_json) + '</td><td><a class="anchor-row-proof" href="'
            + proof + '">Proof</a></td></tr>';
    }).join('');
}

function renderAnchorRowsPage(payload, coin, append){
    let rowsHtml = anchorRowsTableRows(payload, coin);
    if(!append){
        $('#anchor-rows-summary').html(renderAnchorRowsSummary(payload.batch, coin));
        $('#anchor-rows-table').html('<table class="table table-sm mb-0"><thead><tr>'
            + '<th>Leaf</th><th>Kind</th><th>Exact Row JSON</th><th></th></tr></thead>'
            + '<tbody id="anchor-rows-body">' + rowsHtml + '</tbody></table>');
    } else {
        $('#anchor-rows-body').append(rowsHtml);
    }
}

function renderAnchorRowsError(message){
    $('#anchor-rows-summary').html('<tr><td class="text-danger">' + anchorRowsEsc(message) + '</td></tr>');
    $('#anchor-rows-table').html('<span class="text-danger">' + anchorRowsEsc(message) + '</span>');
    $('#anchor-rows-more').addClass('d-none');
}
