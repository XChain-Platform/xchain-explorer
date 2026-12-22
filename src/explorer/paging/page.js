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
 **********************************************************************
 *
 * XChain Explorer - walking one page of rows
 *
 * The loop that decides which of the rows the database returned this request
 * actually sees, and what shape each one goes out in. It counts every row for
 * the page window, counts consecutive SEND and DESTROY legs by action for display,
 * and hands kept rows to the branch table that draws them.
 *
 ********************************************************************/

'use strict';

const { explorerRow } = require('./explorer_row.js');

const MULTI_ROW_ACTION_METHODS = new Set(['getDestroys', 'getSends']);

function actionGroupCount(data){
    let count = 0;
    let previous;
    for(const [index, row] of data.entries()){
        if(index==0 || row.action_index!==previous)
            count++;
        previous = row.action_index;
    }
    return count;
}

function displayedCount(cfg, info, idx, state, win){
    if(cfg.type!='explorer' || !MULTI_ROW_ACTION_METHODS.has(cfg.data.method))
        return false;
    if(idx==1 || info.action_index!==state.previousAction)
        state.actionCount++;
    state.previousAction = info.action_index;
    let count = win.offset ? win.start + state.actionCount : state.actionCount;
    if(['prev','last'].includes(win.action))
        count = win.start + state.actionTotal - (state.actionCount - 1);
    return count;
}

function apiHolderRow(info){
    return {
        address:           info.address,
        amount:            info.amount,
        cursor_address_id: info.cursor_address_id,
        cursor_balance_id: info.cursor_balance_id
    };
}

/**
 * Walk the result set and collect the rows this page shows.
 *
 * @param {object} util the explorer's utility helper
 * @param {object} cfg the request config
 * @param {Array} data the rows the database returned
 * @param {number} total the full record count the query reported
 * @param {object} win the page window pagingWindow() worked out
 * @returns {Array} the rows to send, in the order they were collected
 */
function collectPage(util, cfg, data, total, win){
    let type   = cfg.type;
    let method = cfg.data.method;
    let { start, limit, offset, action, cursorLast } = win;
    const preWindowed = type=='explorer' && cfg.data.sql && cfg.data.sql.sliceWindowed;

    // Placeholder for the results we will actually show
    let show          = [];
    let cnt           = (offset || preWindowed) ? start : 0;
    let count         = 0;
    let count_reverse = 0;
    let displayState  = {
        actionCount: 0,
        actionTotal: (type=='explorer' && MULTI_ROW_ACTION_METHODS.has(method))
            ? actionGroupCount(data) : 0,
        previousAction: undefined
    };

    // Loop through data and determine what to return to use
    for(let idx in data){
        cnt++;
        idx++;
        let info = data[idx-1];

        // Keep track of display count separate from actual count
        count = cnt;

        // Paging backwards returns the rows reversed, so the displayed count
        // has to be worked out from the other end.
        if(['prev','last'].includes(action))
            count = util.bcadd(start,util.bcsub(data.length, util.bcsub(idx, 1)),0);

        // Multi-leg lists number every consecutive leg with its action's position.
        const actionCount = displayedCount(cfg, info, idx, displayState, win);
        if(actionCount!==false)
            count = actionCount;

        // Reverse-count: total minus (count-1), used because latest is first in most cases
        count_reverse = util.bcsub(total,util.bcsub(count, 1),0);

        // Keep only the rows inside the window this request asked for.
        if((cnt > start && cnt <= limit) || offset || cursorLast || preWindowed){
            // API requests return each row's fields under their own names.
            if(type=='api'){
                // Hoist holder token fields while retaining the composite paging keys.
                if(method=='getHolders')
                    info = apiHolderRow(info);
            }
            info = explorerRow(util, info, { cfg, type, method, count, count_reverse });

            show.push(info);

        }
    }
    return show;
}

module.exports = { collectPage };
