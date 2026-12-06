// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { getPreference, chainCoins } from './preferences.js';
import { loadHome } from '../pages/home/loadHome.js';
import { detailConfig } from '../templates/detailRegistry.js';
import {
    detailRequestParams,
    startDefaultTabPrefetch,
    startDetailHeaderRead,
} from '../templates/detailReads.js';
import { listConfig } from '../templates/listRegistry.js';
import { readListPage } from '../templates/listReads.js';
import { startAddressData } from './bootData/address.js';
import { startTokenData } from './bootData/token.js';
import { startTxData } from './bootData/tx.js';

function startHomeData(client, route, storage) {
    const coins = chainCoins(route.network, storage);
    if (coins.length === 0) return null;
    return loadHome(client, route.network, coins, client.prefetch, storage);
}

function startListData(client, route, storage) {
    const pageConfig = listConfig(route.path);
    if (!pageConfig?.endpoint) return null;
    const coins = pageConfig.multiChain === true && !route.coin
        ? chainCoins(route.network, storage)
        : [];
    if (!route.coin && coins.length === 0) return null;
    return readListPage({
        client,
        coin: route.coin,
        coins,
        pageConfig,
        page: 1,
        rowsPerPage: getPreference('rows', storage),
        read: client.prefetch,
    });
}

function startDetailData(client, route) {
    const pageConfig = detailConfig(route.type);
    if (!pageConfig?.endpoint) return null;
    const params = detailRequestParams(pageConfig, route.coin, route.query);
    const header = startDetailHeaderRead(client, pageConfig, params, client.prefetch);
    const tab = startDefaultTabPrefetch(client, pageConfig, params, client.prefetch);
    return Promise.allSettled([header, tab?.request].filter(Boolean));
}

export function startInitialRouteData(client, route, storage) {
    if (!client?.prefetch || route?.kind !== 'page') return null;
    if (route.page === 'home') return startHomeData(client, route, storage);
    if (route.page === 'list') return startListData(client, route, storage);
    if (route.page === 'detail') return startDetailData(client, route);
    if (route.page === 'tx') return startTxData(client, route, storage);
    if (route.page === 'address') return startAddressData(client, route, storage);
    if (route.page === 'token') return startTokenData(client, route, storage);
    return null;
}
