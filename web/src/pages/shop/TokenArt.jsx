// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';

import { TokenPicture } from '../../actions/TokenIcon.jsx';
import { chainDescriptor } from '../../shell/SearchResults.jsx';
import styles from './shop.module.css';

export function TokenArt({ coin, tick, className = '' }) {
    return <TokenPicture coin={coin} tick={tick} side={56} className={className} />;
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
