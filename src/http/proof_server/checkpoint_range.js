/*********************************************************************
 *
 * Copyright © 2025-2026 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC - https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md.
 *
 ********************************************************************/

'use strict';

function checkpointRangeResponse(proofServer, rows) {
    const source = rows || [];
    return {
        checkpoints: source.map((row) => {
            const shaped = proofServer.shapeCheckpoint(row);
            return {
                ...shaped,
                created_at: row.created_at,
                signer_count: shaped.validator_signatures.length,
            };
        }),
        count: source.length,
    };
}

module.exports = { checkpointRangeResponse };
