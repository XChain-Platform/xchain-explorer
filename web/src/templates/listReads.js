// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { listQuery } from '../lists/listPaging.js';
import { loadMultiChainPage } from '../lists/multiChain.js';

export function readListPage({
    client,
    coin,
    coins,
    pageConfig,
    page,
    rowsPerPage,
    read = client.read,
}) {
    if (pageConfig.multiChain === true && !coin) {
        return loadMultiChainPage(
            client,
            coins,
            pageConfig.endpoint,
            page,
            rowsPerPage,
            pageConfig.multiChainSort,
            pageConfig.mapRows,
            read,
        );
    }
    return read(
        pageConfig.endpoint,
        { COIN: coin },
        { query: listQuery(page, rowsPerPage) },
    );
}
