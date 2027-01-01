// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

'use strict';

const gateRegistry = require('../../../consensus/gate_registry');
const KEY = 'list_head_follows_edit_chain.LIST_HEAD_FOLLOWS_EDIT_CHAIN';

async function followsListChain(db, config){
    const resolved = await db.resolveCoinNetwork(config);
    if(!resolved) return false;
    return gateRegistry.activeAt(KEY, resolved.network, resolved.coin,
        await db.getMaxBlockIndex(config), null);
}

// Follow all reachable edits, including invalid parents, as settlement does.
async function descendantHeads(db, config, roots){
    return db.doQuery(config, `WITH RECURSIVE list_chain (root, action_index) AS (
                SELECT l.action_index, l.action_index FROM lists l
                WHERE l.action_index IN (${roots.map(() => '?').join(',')})
                UNION
                SELECT c.root, l.action_index FROM list_chain c
                    INNER JOIN lists l ON (l.list_action_index=c.action_index)
            )
            SELECT c.root,
                MAX(CASE WHEN s.status='valid' THEN l.action_index ELSE c.root END) AS head
            FROM list_chain c
                INNER JOIN lists l ON (l.action_index=c.action_index)
                INNER JOIN index_statuses s ON (s.id=l.status_id)
            GROUP BY c.root`, roots);
}

module.exports = { followsListChain, descendantHeads };
