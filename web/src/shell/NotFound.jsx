// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { HeaderLine } from '../parts/HeaderLine.jsx';

export function NotFound() {
    return (
        <main>
            <HeaderLine title="Page not found" />
            <p>404</p>
            <p>The requested network, coin, or page does not exist.</p>
            <a href="/">Return to XChain Explorer</a>
        </main>
    );
}
