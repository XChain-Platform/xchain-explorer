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
 ********************************************************************/

export function fanout(coins, readOne) {
    const reads = coins.map((coin) => {
        try {
            return Promise.resolve(readOne(coin)).then(
                (data) => ({ coin, ok: true, data }),
                (error) => ({ coin, ok: false, error })
            );
        } catch (error) {
            return Promise.resolve({ coin, ok: false, error });
        }
    });

    return Promise.all(reads);
}
