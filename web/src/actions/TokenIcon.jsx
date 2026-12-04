// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { apiClient } from '../api/client.js';
import { baseOf, networkOf } from '../api/networks.js';
import styles from './tokenIcon.module.css';

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

export function tokenIconUrl(coin, tick) {
    const base = baseOf(coin);
    if (tick == null || tick === '' || base === null) return null;
    return apiClient.url('icon', {
        BASE: base,
        network: networkOf(coin),
        tick,
    });
}

export function TokenIcon({ coin, tick }) {
    const url = tokenIconUrl(coin, tick);
    if (url === null) return null;
    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }
    return (
        <img
            className={styles.tokenIcon}
            src={url}
            onError={useDefaultIcon}
            alt=""
            width="16"
            height="16"
            loading="lazy"
            decoding="async"
        />
    );
}
