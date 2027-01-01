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
 * XChain Explorer - GET /health on a display-only copy
 *
 * The answer a load balancer reads: 200 while the copy's data is within the
 * limit, 503 otherwise. A web server in front may answer any path with a page and
 * 200, so a healthy answer also carries a mark. It is served from the last readings,
 * ahead of the rate limits, so a busy copy is not taken for a broken one. Mounted
 * only when the copy is display-only.
 *
 ********************************************************************/

'use strict';

const { isDisplayOnly } = require('../display/mode.js');

// Present only in a healthy answer, and part of no page: what a check must look for.
const HEALTHY_MARK = { check: 'xchain-explorer-copy-ok' };

const STARTING = { healthy: false, fields: { copy: 'display-only', data_age_seconds: null, reason: 'STARTING' } };

/**
 * The display-only copy's verdict on itself, or null on any other explorer.
 *
 * @param {object} configInfo src/config.js, for its live env view
 * @param {object|null} explorer the explorer, null until it is built
 * @returns {{healthy: boolean, fields: object}|null}
 */
function displayHealth(configInfo, explorer){
    if(!isDisplayOnly(configInfo && configInfo.env)) return null;
    return explorer && explorer.dataAge ? explorer.dataAge.health() : STARTING;
}

function mountDisplayHealth(app, configInfo, getExplorer){
    if(!isDisplayOnly(configInfo && configInfo.env)) return;
    app.get('/health', (req, res) => {
        const { healthy, fields } = displayHealth(configInfo, getExplorer());
        res.set('Cache-Control', 'no-store');
        const verdict = healthy ? { ...HEALTHY_MARK, status: 'healthy' } : { status: 'unhealthy' };
        res.status(healthy ? 200 : 503).json({ ...verdict, ...fields });
    });
}

module.exports = { displayHealth, mountDisplayHealth };
