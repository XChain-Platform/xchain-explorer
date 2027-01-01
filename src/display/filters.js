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
 * XChain Explorer - what a replication connection's filters leave out
 *
 * A database outside the filters stays readable and simply stops changing, so
 * neither the replication status nor a read of it shows the loss. A filter that
 * takes only part of a database counts as leaving it out. The one exception is a table
 * a copy never reads: leaving it out by its exact name loses nothing the pages show.
 *
 ********************************************************************/

'use strict';

// Tables a copy may lack, each with the only method that reads it: explorer.hubLocalGate
// refuses that method on a copy, so the two always agree. Hub settings stay on the master.
const OPTIONAL_TABLES = { configs: 'getConfigs' };
const OPTIONAL_METHODS = new Set(Object.values(OPTIONAL_TABLES));

const list = (value) => String(value || '').split(',').map((name) => name.trim()).filter(Boolean);
const schemaOf = (table) => table.split('.')[0];
const isOptional = (table) => Object.hasOwn(OPTIONAL_TABLES, table.slice(schemaOf(table).length + 1));

// In a wildcard filter % and _ stand for other characters, unless a backslash precedes them.
function matches(pattern, name){
    const WILD = { '%': '.*', _: '.' };
    const source = pattern.replace(/\\?[^]/g, (part) => WILD[part] || part.slice(-1).replace(/\W/, '\\$&'));
    return new RegExp('^' + source + '$').test(name);
}

/**
 * Whether the filters of one connection leave out a database, or a part of it.
 *
 * @param {object} row the connection's SHOW ALL SLAVES STATUS row
 * @param {string} schema the database's name
 * @returns {boolean} true when not every change to the database arrives
 */
function leavesOut(row, schema){
    const only = list(row.Replicate_Do_DB);
    if(only.length > 0 && !only.includes(schema)) return true;
    if(list(row.Replicate_Ignore_DB).includes(schema)) return true;
    if(list(row.Replicate_Ignore_Table).some((table) => schemaOf(table) === schema && !isOptional(table))) return true;
    if(list(row.Replicate_Wild_Ignore_Table).some((table) => matches(schemaOf(table), schema))) return true;
    const wild = list(row.Replicate_Wild_Do_Table);
    if(!wild.length && !list(row.Replicate_Do_Table).length) return false;
    return !wild.some((table) => table.endsWith('.%') && matches(schemaOf(table), schema));
}

module.exports = { leavesOut, OPTIONAL_METHODS };
