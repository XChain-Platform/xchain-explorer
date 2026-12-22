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
 * XChain Explorer - optional checkpoint-schema overrides
 *
 ********************************************************************/

'use strict';

function propertyName(field){
    return String(field).replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());
}

function sourceLabel(field){
    return field === 'validators_name' ? 'validator' : String(field).replace(/_name$/, '');
}

// Read one table from an optional schema on the checkpoint block. Empty and
// absent overrides preserve hubSource's fallback and all of its error handling.
// An unsafe configured identifier throws instead of quietly reading another DB.
function schemaOverrideSource(db, config, table, field){
    const src  = db.checkpointDb ? db.checkpointDb[config.coin] : null;
    const name = src ? src[propertyName(field)] : null;
    if(!name) return db.hubSource(config, table);
    if(!/^[A-Za-z0-9_$]+$/.test(name))
        throw new Error('Unsafe ' + sourceLabel(field) + ' hub schema name for coin ' + config.coin +
            ': fix database.checkpoint.' + field + ' to serve ' + table + '.');
    return { table: '`' + name + '`.' + table };
}

module.exports = { schemaOverrideSource };
