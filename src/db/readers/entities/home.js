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
 * XChain Explorer - the home-page aggregate
 *
 * The home page needs the same network, block and history reads as their
 * standalone routes, plus the actions list total. This composition runs those
 * four reads while preserving each reader's paging and count path.
 *
 ********************************************************************/

'use strict';

function listConfig(config, method){
    return {
        ...config,
        data: {
            method,
            search: null,
            type: null,
            path: config.data.path,
            query: { ...(config.data.query || {}) },
            sql: {
                order: null,
                limit: null,
                where: { data: '', offset: '', offsetArgs: [] }
            },
            offset: { action: null, start: null, stop: null }
        }
    };
}

function limitedReader(db, limit){
    const reader = Object.create(db);
    const queued = [];
    let active = 0;
    const advance = () => {
        while(active < limit && queued.length){
            const job = queued.shift();
            active++;
            db.doQuery(...job.args).then(job.resolve, job.reject).finally(() => {
                active--;
                advance();
            });
        }
    };
    reader.doQuery = (...args) => new Promise((resolve, reject) => {
        queued.push({ args, resolve, reject });
        advance();
    });
    return reader;
}

class HomeReaders {
    async getHome(config){
        const networkConfig = listConfig(config, 'getNetwork');
        const blocksConfig = listConfig(config, 'getBlocks');
        const historyConfig = listConfig(config, 'getHistory');
        const actionsConfig = listConfig(config, 'getActions');

        // Share six connections across the four concurrent reader families.
        // History receives half that budget for its handler statement fan-out.
        const reader = limitedReader(this, 6);
        historyConfig.actionSummaryConcurrency = 3;
        const [networkRead, blocksRead, historyRead, actionsRead] = await Promise.all([
            reader.getData(networkConfig),
            reader.getData(blocksConfig),
            reader.getData(historyConfig),
            reader.getData(actionsConfig)
        ]);
        const [network] = networkRead;
        const [blocks, blocksTotal] = blocksRead;
        const [history, historyTotal] = historyRead;
        const [actions, actionsTotal] = actionsRead;

        return [{
            network,
            blocks: { data: blocks, total: blocksTotal },
            history: { data: history, total: historyTotal },
            actions: { data: actions, total: actionsTotal },
            actionsTotal
        }];
    }
}

module.exports = HomeReaders.prototype;
