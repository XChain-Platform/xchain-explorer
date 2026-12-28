// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { ago, date, int } from '../../parts/format.js';
import styles from './feePrice.module.css';

// Name who agreed on the price and when, leaving out what the round does not say
export function PriceAgreement({ round, coin }) {
    const count = round?.validators > 0
        ? `by ${int(round.validators)} ${round.validators === 1 ? 'validator' : 'validators'}`
        : null;
    const age = round?.time > 0
        ? <time className={styles.age} title={date(round.time)}>{ago(round.time)}</time>
        : null;
    let text = 'Price rounds';
    if (count && age) text = <>Agreed {count}, {age}</>;
    else if (count || age) text = <>Agreed {count ?? age}</>;

    return (
        <a className={styles.agreement} href={`/${encodeURIComponent(coin)}/price_snapshots`}>
            {text}
        </a>
    );
}
