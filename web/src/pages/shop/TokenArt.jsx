// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';

import { tokenIconUrl } from '../../actions/TokenIcon.jsx';
import { apiClient } from '../../api/client.js';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './shop.module.css';

const DEFAULT_TOKEN_ICON = apiClient.url('iconDefault', {});

export function TokenArt({ coin, tick, className = '' }) {
    function useDefaultIcon(event) {
        if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
            event.currentTarget.src = DEFAULT_TOKEN_ICON;
        }
    }

    return (
        <img
            className={className}
            src={tokenIconUrl(coin, tick) ?? DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width="56"
            height="56"
            loading="lazy"
            decoding="async"
        />
    );
}

// Names what can be sent, with the icon of the token or of the blockchain's own coin.
export function Currency({ coin, currency }) {
    return (
        <span className={styles.currency}>
            {currency.token
                ? <TokenArt coin={coin} tick={currency.code} className={styles.currencyIcon} />
                : <span aria-hidden="true"><ChainBadge descriptor={chainDescriptor(coin)} size="md" /></span>}
            <span>{currency.code}</span>
        </span>
    );
}
