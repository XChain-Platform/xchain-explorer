// Copyright © 2025–2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

function checkpointListConfig(coin, query){
    return {
        coin,
        type: 'api',
        file: null,
        data: {
            method: 'getCheckpoints',
            search: null,
            search2: null,
            search3: null,
            type: null,
            path: '/' + coin + '/api/checkpoints',
            query: query || {},
            sql: { order: null, limit: null, where: { data: '', offset: '', offsetArgs: [] } },
            offset: { action: null, start: null, stop: null }
        }
    };
}

module.exports = { checkpointListConfig };
