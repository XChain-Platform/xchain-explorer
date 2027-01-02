// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { DEFAULT_TOKEN_ICON, tokenIconUrl, useTokenIcon } from './tokenIcons.js';
import styles from './tokenIcon.module.css';

export { tokenIconUrl };

function useDefaultIcon(event) {
    if (event.currentTarget.getAttribute('src') !== DEFAULT_TOKEN_ICON) {
        event.currentTarget.src = DEFAULT_TOKEN_ICON;
    }
}

// The icon of a token, or the default logo, in a square of this many pixels.
export function TokenPicture({ coin, tick, side, className = '', lazy = true }) {
    const { url } = useTokenIcon(coin, tick, side <= 32);
    return (
        <img
            className={className}
            src={url ?? DEFAULT_TOKEN_ICON}
            onError={useDefaultIcon}
            alt=""
            width={side}
            height={side}
            {...(lazy ? { loading: 'lazy', decoding: 'async' } : {})}
        />
    );
}

export function TokenIcon({ coin, tick }) {
    if (tokenIconUrl(coin, tick) === null) return null;
    return <TokenPicture coin={coin} tick={tick} side={16} className={styles.tokenIcon} />;
}
