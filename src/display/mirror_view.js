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
 * XChain Explorer - the hub mirror as a display-only copy sees it
 *
 * Stands in for HubMirrorSyncManager where another explorer writes the mirror
 * and replication delivers it. It answers the same questions for the staleness
 * gate and the status route, so both kinds of copy refuse and annotate alike,
 * but opens no hub connection and creates no schema or table.
 *
 * The writer's hub stream position lives in its memory only, so the mirror lag
 * is reported as unknown (null), never as 0.
 *
 ********************************************************************/

'use strict';

const HubMirrorSyncManager = require('../mirror/sync_manager.js');
const { hubRowsSql } = require('../db/display_sql.js');

const PROBE_INTERVAL_MS = 5000;
// Counts on from the start of the process, so a corrected system clock changes nothing.
const elapsedMs = () => performance.now();

class DisplayMirrorView extends HubMirrorSyncManager {

    async start(){
        if(this._started) return;
        this._started = true;
        const targets = this.explorer.db.checkpointDb || {};
        for(const coinKey of Object.keys(targets)){
            const target = targets[coinKey];
            if(!target.selfSync) continue;
            const key  = target.host + '|' + target.port + '|' + target.name;
            const inst = this.instances.get(key);
            if(inst) inst.coins.push(coinKey);
            else this.instances.set(key, { target, coins: [coinKey], pool: null, sync: null, filled: false, probedAt: -Infinity });
        }
        await Promise.all([...this.instances.values()].map((inst) => this.probe(inst)));
    }

    // Latch once the replicated mirror holds rows: an empty one reads as an outage.
    async probe(inst){
        if(inst.filled || elapsedMs() - inst.probedAt < PROBE_INTERVAL_MS) return;
        inst.probedAt = elapsedMs();
        const schema = String(inst.target.name);
        if(!/^[A-Za-z0-9_$]+$/.test(schema)) return;
        try {
            const rows = await this.explorer.db.doQuery({ coin: inst.coins[0], data: {} },
                hubRowsSql(schema), [], null, { suppressErrorLog: true });
            inst.filled = Boolean(rows && rows.length && Number(rows[0].filled) === 1);
        } catch(_){ /* unreadable stays unfilled until a later probe */ }
    }

    statusForCoin(coinKey){
        const inst = this.instanceForCoin(coinKey);
        if(!inst) return null;
        this.probe(inst);
        return {
            enabled:          true,
            configured:       true,
            bootstrapDrained: inst.filled,
            everBootstrapped: inst.filled,
            streamWatermark:  0,
            mirrorLagSeconds: null
        };
    }
}

module.exports = DisplayMirrorView;
