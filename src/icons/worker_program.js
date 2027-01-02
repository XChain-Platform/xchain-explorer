/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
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
 * XChain Explorer - icon worker, the program
 *
 * Started by deploy/xchain-icons.service beside the explorer, never by it. Without
 * EXPLORER_ICON_WORKER=1 it says so and ends.
 *
 ********************************************************************/

'use strict';

const dns = require('dns');
const axios = require('axios');
const dotenv = require('dotenv');
const configInfo = require('../config.js');
const hubConnector = require('../connectors/hub');
const Utility = require('../lib/utility.js');
const Database = require('../db/index.js');
const { patchConsole, getLogger } = require('../observability');
const { PlainTokens } = require('../share/plain_tokens.js');
const { iconSettings } = require('./settings.js');
const { Chain } = require('./chain.js');
const { Outside } = require('./outside.js');
const { IconDrawer } = require('./draw.js');
const { IconStore } = require('./store.js');
const { IconWorker } = require('./worker.js');

const STOP_MS = 10 * 1000;

const log = getLogger();

// The same settings as the explorer's, except that every database session refuses to
// write, and that no hub table has to be there, because none is read.
const READ_ONLY = { EXPLORER_DISPLAY_ONLY: '1', ALLOW_NO_COLOCATED_HUB_DB: '1' };

function readOnly(config){
    const env = new Proxy({}, { get: (_, key) => READ_ONLY[key] || config.env[key], has: () => true });
    return Object.create(config, { env: { value: env } });
}

async function main(){
    dotenv.config({ quiet: true });
    patchConsole({ service: 'xchain-icons', version: require('../../package.json').version });
    const settings = iconSettings(configInfo.env);
    if(!settings.on) return log.info('ICON_WORKER_OFF', { detail: 'EXPLORER_ICON_WORKER is not 1' });

    const store = new IconStore(settings.dir, { log });
    await store.open();
    const endpoints = hubConnector.parseEndpoints();
    await configInfo.getConfig(endpoints);
    const config = readOnly(configInfo);
    const db = new Database({ configInfo: config, util: new Utility(config) });
    await db.init();
    if(endpoints) configInfo.startSync(endpoints);

    const worker = new IconWorker({
        chain:   new Chain(db),
        outside: new Outside({ axios, dns }),
        drawer:  new IconDrawer(),
        plain:   new PlainTokens(settings.plainTokens, { log }),
        store
    }, { log });
    const stop = () => {
        // Each picture stands on its own, so nothing is lost when the end comes early.
        setTimeout(() => process.exit(1), STOP_MS).unref();
        configInfo.stopSync();
        worker.stop().then(() => db.close()).then(() => process.exit(0), () => process.exit(1));
    };
    for(const signal of ['SIGTERM', 'SIGINT']) process.on(signal, stop);
    log.info('ICON_WORKER_STARTED', { dir: settings.dir, places: new Chain(db).places().map(({ coin }) => coin) });
    await worker.run();
}

module.exports = { readOnly };

if(require.main === module){
    main().catch((error) => {
        log.error('ICON_WORKER_FAILED', { err: error.message, stack: error.stack });
        process.exit(1);
    });
}
