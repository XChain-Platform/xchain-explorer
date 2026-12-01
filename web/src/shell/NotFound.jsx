// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

export function NotFound() {
    return (
        <main aria-labelledby="not-found-title">
            <p>404</p>
            <h1 id="not-found-title">Page not found</h1>
            <p>The requested network, coin, or page does not exist.</p>
            <a href="/">Return to XChain Explorer</a>
        </main>
    );
}
