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
 * XChain Explorer - Database statements: a display-only copy's readings
 *
 * What src/display/ sends to judge its own database: the replication status and one
 * small read per schema. Text only; the callers choose the connection and the limits.
 *
 ********************************************************************/

'use strict';

const STATUS_SQL = 'SHOW ALL SLAVES STATUS';

const quoted = (name) => '`' + String(name).replace(/`/g, '``') + '`';
const oneRow = (schema, table) => 'SELECT 1 FROM ' + (schema ? quoted(schema) + '.' : '') + table + ' LIMIT 1';

// Whether a hub schema holds rows; it reads both tables, so it fails when either is unreadable.
function hubRowsSql(schema){
    return 'SELECT EXISTS(SELECT 1 FROM ' + quoted(schema) + '.state_checkpoints) OR ' +
        'EXISTS(SELECT 1 FROM ' + quoted(schema) + '.price_snapshots) AS filled';
}

module.exports = { STATUS_SQL, oneRow, hubRowsSql };
