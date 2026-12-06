// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { NETWORKS } from '../api/networks.js';
import { listConfig as registeredListConfig } from '../templates/listRegistry.js';

export function resolveNetworkList(
    { pathname },
    { listConfig = registeredListConfig } = {},
) {
    const routePath = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    const parts = routePath.split('/').slice(1);

    if (parts.length !== 2 || !NETWORKS.includes(parts[0])) return null;

    const [network, path] = parts;
    if (listConfig(path)?.multiChain !== true) return null;

    return { kind: 'page', page: 'list', network, path, multiChain: true };
}
