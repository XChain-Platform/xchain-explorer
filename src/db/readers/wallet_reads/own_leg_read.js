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
 * XChain Explorer - the one read behind an address's own legs
 *
 * One statement for a whole history page: the valid SEND legs naming the
 * asked addresses, in wire order, and the ledger credits of the page's
 * AIRDROP actions, which record no destination of their own. A fee donated to
 * the address under an airdrop shares its credit row, so it is read beside it.
 *
 * One part of src/db/readers/wallet_reads.js.
 *
 ********************************************************************/

'use strict';

const sql = require('../../action_detail/tokens_sql.js');
const { columnsPresent } = require('../../schema_probe.js');

const marks = (list) => list.map(() => '?').join(',');

// Valid legs only; the (action_index) and (destination_id) indexes serve the join.
function sendLegsOf(indexes, addresses, ordered){
    return `SELECT s.action_index AS action_index, ia.address AS address, it.tick, s.amount, ${ordered ? 's.leg_ordinal' : '0'} AS leg, NULL AS fee
            FROM index_addresses ia
                INNER JOIN sends s ON (s.destination_id=ia.id AND s.action_index IN (${marks(indexes)}))
                INNER JOIN index_statuses st ON (st.id=s.status_id AND st.status='valid')
                LEFT  JOIN index_tickers it ON (it.id=s.tick_id)
            WHERE ia.address IN (${marks(addresses)})`;
}

function airdropCreditsOf(indexes, addresses){
    return `SELECT c.action_index AS action_index, ia.address AS address, it.tick, c.amount, 0 AS leg, f.amount AS fee
            FROM index_addresses ia
                INNER JOIN credits c ON (c.address_id=ia.id AND c.action_index IN (${marks(indexes)}))
                LEFT  JOIN index_tickers it ON (it.id=c.tick_id)
                LEFT  JOIN fees f ON (f.action_index=c.action_index AND f.destination_id=c.address_id
                    AND f.tick_id=c.tick_id AND f.method>1)
            WHERE ia.address IN (${marks(addresses)})`;
}

class OwnLegReaders {
    // Every leg of the listed actions that paid one of `addresses`.
    async getOwnLegs(config, sendIndexes, airdropIndexes, addresses){
        const parts = [];
        const args  = [];
        if(!addresses.length) return [];
        if(sendIndexes.length){
            const ordered = await columnsPresent(this, config, 'sends', [sql.LEG_ORDINAL_COLUMN]);
            parts.push(sendLegsOf(sendIndexes, addresses, ordered));
            args.push(...sendIndexes, ...addresses);
        }
        if(airdropIndexes.length){
            parts.push(airdropCreditsOf(airdropIndexes, addresses));
            args.push(...airdropIndexes, ...addresses);
        }
        if(!parts.length) return [];
        const rows = await this.doQuery(config, parts.join(' UNION ALL ') + ' ORDER BY action_index, leg, tick, address', args);
        return rows || [];
    }
}

module.exports = OwnLegReaders.prototype;
