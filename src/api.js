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
 * XChain Explorer - API
 * 
 * This file parses in environmental variables and starts up the explorer instance
 * 
 ********************************************************************/

const dotenv         = require('dotenv');
const express        = require('express');
const XChainExplorer = require('./XChainExplorer.js');
const configInfo     = require('./config.js');
const vmQuery         = require('./contract/vm_query.js');
const staticMounts    = require('./http/static_mounts.js');     // the one file-serving mount list, shared with XChainExplorer
const { createShutdown, createExplorerDrain } = require('./http/shutdown.js');
const { getLogger } = require('./observability');
const coins           = require('./coins');
const { buildFederationRpc } = require('./federation');         // the five keyed federation reads validators without a DOGE indexer use

// The boot steps startApi() runs, in mount order. Each one takes the app plus
// whatever it needs from this entry, so no step requires a module the api
// suites stub here, and the order the service comes up in stays readable in
// startApi() itself.
const { applyCacheControl }  = require('./http/cache_control.js');
const { applySecurityHeaders, applyProxyTrust } = require('./http/api_boot/security_headers.js');
const { applyCors }          = require('./http/api_boot/cors.js');
const { applyRateLimits }    = require('./http/api_boot/rate_limits.js');
const { applyObservability } = require('./http/api_boot/observability.js');
const { applyJsonBody, applyBodyErrorHandler } = require('./http/api_boot/json_body.js');
const { startHttpListener }  = require('./http/api_boot/http_listener.js');
const { startTlsListener }   = require('./http/api_boot/tls.js');
const { resolveBindHost }    = require('./http/api_boot/bind_host.js');
const { mountJsonRpc }       = require('./http/api_boot/json_rpc.js');
const { startWebsockets }    = require('./http/api_boot/websocket.js');
const { createBridgePanelHandlers, mountBridgePanelRoutes, bridgeHubEndpoints } = require('./http/bridge_panel_routes.js');
const { mountConnectDemoRoutes } = require('./http/connect_demo_routes.js');
const { displayHealth, mountDisplayHealth } = require('./http/display_health.js');
const displayMode = require('./display/mode.js');
const { applyServerTiming } = require('./observability/request_timing.js');

// Read the .env file before anything below reads an environment variable.
dotenv.config({ quiet: true });

// Before anything else logs. installObservability does not run until
// ~150 lines further down, inside startApi(), and this covers every line
// between here and there (config-fetch failures, the consensus-pin check).
const { patchConsole } = require('./observability');
patchConsole({
    service: 'xchain-explorer',
    version: require('../package.json').version,
    network: configInfo.env.NETWORK || ''
});
// Resolves to the shipper once installObservability runs in startApi(), and to
// bare console before that.
const log = getLogger();

//xchain-hub endpoints (multi-instance with fallback)
const xchainHubConnector = require('./connectors/hub');
const HUB_ENDPOINTS = xchainHubConnector.parseEndpoints();
const EXPLORER_API_PORT_HTTP  = configInfo.env.EXPLORER_API_PORT_HTTP  || 8080;
const EXPLORER_API_PORT_HTTPS = configInfo.env.EXPLORER_API_PORT_HTTPS || 8081;
// Loopback unless the deployment widens it; see src/http/api_boot/bind_host.js.
const EXPLORER_BIND_HOST      = resolveBindHost(configInfo.env);

// Everything the shutdown drain has to take down, published from startApi() as it
// is built. Module scope because the signal handler is registered at load, before
// startApi() has run: a SIGTERM that lands during startup finds the pieces that
// exist so far and skips the rest, which is the correct partial-boot behaviour.
const runtime = {
    httpServer:     null,
    httpsServer:    null,
    wsServer:       null,
    changeDetector: null,
    explorer:       null
};

// GET and HEAD static assets (icons, images) are served from disk, cost no DB
// work, and every page pulls a burst of them at once, so they are exempt from
// both guards in api_boot/rate_limits.js.
// Other methods fall through static mounts and remain counted by both guards.
//
// Exempt by FIRST PATH SEGMENT, from the one mount list in
// src/http/static_mounts.js, never by file extension: a suffix is a claim about
// what a URL looks like, not about what serves it. Match on it and
// /BTC/api/search/needle.png reads as an image, skips both guards, and
// still routes to the catch-all API handler, so any suffixed path buys
// unlimited DB-backed search.
const isStaticAsset = staticMounts.isStaticAsset;

// The method map the JSON-RPC dispatcher serves. Built on this entry rather than
// in the boot step that mounts it because ping probes the DB pool the entry
// owns. The explorer arrives as a getter: it does not exist yet when startApi()
// builds the controller, and the closure must see the instance assigned later.
function createJsonRpcController(getExplorer, requestGate){
    const DB_PROBE_TIMEOUT_MS = 2000;

    return {
        // Checks that the explorer is up and can reach at least one DB pool.
        // Returns status:"degraded" + 503 when all pool probes time out or fail.
        async ping(params, {res}) {
            // request_gate exposes the global concurrency cap plus how many
            // requests it has shed; a climbing shed count is the only
            // outward sign that a distinct-IP stampede is being refused.
            const display = displayHealth(configInfo, getExplorer());
            const base = {
                slowRequests: XChainExplorer.getSlowRequests(),
                ...XChainExplorer.getLatencyStats(),
                request_gate: requestGate.getStats(),
                websocket: runtime.wsServer ? runtime.wsServer.getStats() : null,
                ...(display ? display.fields : {})
            };
            // Try a SELECT 1 against the first available DB pool. This catches the
            // case where the process is up but MariaDB is unreachable.
            try {
                const explorer = getExplorer();
                const db    = explorer && explorer.db;
                const pools = db && db.pools ? db.pools : {};
                const coin  = Object.keys(pools)[0];
                // No pool at all is unhealthy, not a check to skip. The HTTP server
                // listens before explorer.init() finishes populating pools, and a cold
                // container that cannot reach the hub for its config never populates
                // them, so falling through to success previously reported a node that
                // can serve nothing as healthy. The WebSocket start below already
                // treats an empty pool set as "do not serve"; the probe now agrees.
                if(!coin){
                    res.status(503);
                    return { status: 'degraded', db: false, ...base };
                }
                await Promise.race([
                    db.pingPool({ coin, data: {} }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DB_PROBE_TIMEOUT_MS))
                ]);
                if(display && !display.healthy){
                    res.status(503);
                    return { status: 'degraded', db: true, ...base };
                }
                return { status: 'success', db: true, ...base };
            } catch(err) {
                res.status(503);
                return { status: 'degraded', db: false, ...base };
            }
        },

        // getrollcallsigners, getanchoraction, getanchorconfirmations, getarchiveanchor and
        // getpricebatches, served off the routed coin's replica, public like every other
        // route and bounded by the same per-IP rate limit.
        ...buildFederationRpc(getExplorer, configInfo)
    }
}

function createApp(options = {}){
    const appConfigInfo = options.configInfo || configInfo;
    const hubEndpoints = Object.prototype.hasOwnProperty.call(options, 'hubEndpoints')
        ? options.hubEndpoints : HUB_ENDPOINTS;
    const app = options.app || express();

    applyServerTiming(app, appConfigInfo.env);
    // First, so the refusals the guards below answer are stamped no-store too.
    applyCacheControl(app);
    applySecurityHeaders(app, appConfigInfo);
    applyCors(app, appConfigInfo);
    let explorer = null;
    mountDisplayHealth(app, appConfigInfo, () => explorer);
    const requestGate = applyRateLimits(app, appConfigInfo, isStaticAsset);
    applyObservability(app, appConfigInfo);
    applyJsonBody(app, XChainExplorer);
    applyProxyTrust(app);

    const jsonRpcController = createJsonRpcController(() => explorer, requestGate);
    const bridgeHub = bridgeHubEndpoints(hubEndpoints, appConfigInfo.env);
    mountBridgePanelRoutes(app, () => explorer,
        bridgeHub ? new xchainHubConnector(bridgeHub) : null);
    mountConnectDemoRoutes(app);

    explorer = new XChainExplorer(app, appConfigInfo);
    mountJsonRpc(app, appConfigInfo, jsonRpcController);
    // Last, so a body refusal from any parser above reaches it.
    applyBodyErrorHandler(app);

    return { app, explorer };
}

// Brings the whole service up in order: consensus pin, config, guards, routes,
// listeners, then the live feed.
async function startApi(){
    // A malformed display-only setting stops the start: guessing could run a second writer.
    if(displayMode.isDisplayOnly(configInfo.env))
        log.info('DISPLAY_ONLY_COPY', { max_data_age_seconds: displayMode.maxDataAgeSeconds(configInfo.env) });

    // Verify the bundled coin files against CONSENSUS_CONFIG_PIN before the hub
    // config fetch, the DB pool, the proof server or any route exists. The
    // explorer answers proof-liveness questions and serves burn/gas/protocol
    // addresses straight out of this pinned consensus subset, so a bundle that
    // drifted on THIS host must halt rather than answer from a registry nobody
    // verified. CI hashes the checkout, never the running artifact. All networks
    // (the XChainHub.start form) because the explorer bundles and serves all
    // three. A null pin (mainnet, pre-arm) skips; a mismatch throws, uncaught.
    for(const net of coins.NETWORKS) coins.verifyConsensusPin(net);

    // The explorer config, fetched from the hub when endpoints are configured.
    let config = await configInfo.getConfig(HUB_ENDPOINTS);

    const app = express();
    const built = createApp({ app, configInfo, hubEndpoints: HUB_ENDPOINTS });
    const explorer = built.explorer;

    const httpServer = startHttpListener(app, runtime, EXPLORER_API_PORT_HTTP, EXPLORER_BIND_HOST, log);
    // Secondary and optional. Both the drain and the WS upgrade below read
    // runtime.httpsServer, which a bind failure clears, so neither ever holds a
    // listener that never bound.
    startTlsListener(app, config, runtime, EXPLORER_API_PORT_HTTPS, EXPLORER_BIND_HOST, log);

    // Published before init(): init() is what builds the pools, and a signal landing
    // partway through it must still reach db.close() for whatever was built so far.
    runtime.explorer = explorer;
    await explorer.init()

    // Schedule periodic refresh so new coin/network entries published by
    // the hub after startup get picked up without a container restart.
    // Started only after the explorer instance exists so the database's
    // config-changed listener is registered before the first sync tick can
    // fire; otherwise an early tick could rebuild config with no subscriber
    // listening and the connection pools would silently miss the update.
    // In standalone mode (NO_HUB=1) HUB_ENDPOINTS is null and config comes from
    // src/config.json, which doesn't change at runtime, so skip the periodic
    // hub refresh entirely rather than tick a disabled hub.
    if(HUB_ENDPOINTS) configInfo.startSync(HUB_ENDPOINTS);

    startWebsockets({ configInfo: configInfo, explorer: explorer, httpServer: httpServer,
                      httpsServer: runtime.httpsServer, runtime: runtime });
}

// Last-resort backstop against a single request killing the whole process.
// The route handlers are fire-and-forget (`(req,res) => this.processX(...)`), so a
// throw in an async handler outside its own try/catch surfaces here as an unhandled
// rejection; under Node's default (--unhandled-rejections=throw) that terminates the
// process, i.e. an unauthenticated crash-loop DoS. The catch-all route already
// degrades its own rejections to a 500; this covers every other handler. The explorer
// is read-only and holds no per-request shared mutable state, so logging and staying
// alive is the correct availability posture (the error is still logged for triage).
process.on('unhandledRejection', (reason) => {
    log.error('UNHANDLED_REJECTION', { detail: 'process kept alive', err: reason && reason.message ? reason.message : reason, stack: reason && reason.stack });
});

// Say at boot that contract simulation is refusing, not only under the first
// request. Setting EXPLORER_VM_QUERY_ENABLED is an operator turning
// the endpoint on; if the vendored VM drifted, vm-query's gate keeps it closed,
// and the boot log is where that disagreement is cheapest to notice. Silent when
// the flag is off: a stale VM nothing loads is not an operational fault.
if(vmQuery.isEnabled()){
    const vmFault = vmQuery.consensusFault();
    if(vmFault)
        log.error('VM_QUERY_REFUSING', {
            fault: vmFault,
            detail: 'EXPLORER_VM_QUERY_ENABLED is set but contract simulation is refusing; use the canonical Node runtime, ' +
                'check the deployed VM, refresh it if needed, then restart'
        });
}

// Graceful shutdown. node is PID 1 in the image, so `docker stop` delivers
// SIGTERM here. This replaces a handler that tore down the VM worker and then
// called process.exit(0) immediately: that dropped every in-flight HTTP request
// and cut every WebSocket mid-frame, and it never closed the MariaDB pools. It
// also never ran in production, because npm was PID 1 and swallowed the signal,
// so it read as drain coverage while providing none.
//
// The drain is bounded by its own hard-exit timer (src/http/shutdown.js): installing
// a handler removes node's default terminate, so a drain that hangs must still
// end the process rather than linger until the supervisor's SIGKILL.
// `runtime` is passed by reference and read when the drain RUNS, never captured
// here: startApi() fills it in as each piece comes up, and this handler is
// registered before any of them exist.
runtime.configInfo = configInfo;
runtime.vmQuery    = vmQuery;
const shutdown = createShutdown({ drain: createExplorerDrain(runtime) });
for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => shutdown(sig));
}

module.exports = { createApp, createBridgePanelHandlers, mountBridgePanelRoutes };

// Start when this is the entry script, when the entry script requires it (a
// process manager's wrapper), or when node -e or stdin requires it. An ESM
// entry also leaves require.main undefined, and test runners such as mocha 12
// are ESM entries, so an undefined require.main alone must never start it.
const launcher = module.parent;
const evalLaunch = !!launcher && (launcher.id === '[eval]' || launcher.id === '[stdin]');
if(require.main === module || (!!require.main && launcher === require.main) || evalLaunch){
    startApi().catch(err => {
        log.error('FATAL_STARTUP_ERROR', { err: err && err.message ? err.message : err, stack: err && err.stack });
        process.exit(1);
    });
}
