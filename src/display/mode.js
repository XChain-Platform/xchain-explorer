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
 * XChain Explorer - the display-only setting
 *
 * A display-only copy serves from read-only database replicas beside other
 * copies. It writes nothing: no hub mirror client, no table creation, no icon
 * downloader, and every database session it opens is read-only.
 *
 ********************************************************************/

'use strict';

const DEFAULT_MAX_DATA_AGE_S = 60;
const MIN_MAX_DATA_AGE_S     = 20;
const READ_ONLY_SESSION_SQL  = ', SESSION tx_read_only=1';

/**
 * Whether this process is a display-only copy (EXPLORER_DISPLAY_ONLY, default off).
 *
 * @param {object} env the live env view
 * @returns {boolean} true for 1 or true, false for unset, empty, 0 or false
 * @throws {Error} on any other value, so a typo never starts a second writer
 */
function isDisplayOnly(env){
    const raw = String((env && env.EXPLORER_DISPLAY_ONLY) || '').trim().toLowerCase();
    if(raw === '' || raw === '0' || raw === 'false') return false;
    if(raw === '1' || raw === 'true') return true;
    throw new Error('EXPLORER_DISPLAY_ONLY must be 1 or 0');
}

/**
 * The data age, in seconds, past which a display-only copy is not healthy.
 *
 * @param {object} env the live env view
 * @returns {number} EXPLORER_DISPLAY_MAX_DATA_AGE_S, default 60
 * @throws {Error} on a value that is not a whole number, or too short to measure
 */
function maxDataAgeSeconds(env){
    const raw = String((env && env.EXPLORER_DISPLAY_MAX_DATA_AGE_S) || '').trim();
    if(raw === '') return DEFAULT_MAX_DATA_AGE_S;
    if(!/^[1-9][0-9]*$/.test(raw) || Number(raw) < MIN_MAX_DATA_AGE_S)
        throw new Error('EXPLORER_DISPLAY_MAX_DATA_AGE_S must be a whole number of seconds, at least ' + MIN_MAX_DATA_AGE_S);
    return Number(raw);
}

/**
 * The replication connection that feeds this explorer, in lower case as the server compares names.
 *
 * @param {object} env the live env view
 * @returns {string} EXPLORER_DISPLAY_REPLICATION_CONNECTION, default the unnamed connection
 */
function replicationConnection(env){
    return String((env && env.EXPLORER_DISPLAY_REPLICATION_CONNECTION) || '').trim().toLowerCase();
}

module.exports = { isDisplayOnly, maxDataAgeSeconds, replicationConnection, READ_ONLY_SESSION_SQL };
