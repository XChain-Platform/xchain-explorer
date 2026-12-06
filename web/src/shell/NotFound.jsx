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
import partStyles from '../parts/parts.module.css';

export function NotFoundActions({ network, doc = globalThis.document }) {
    const focusSearch = (event) => {
        event.preventDefault();
        doc.querySelector('form[role="search"] input[type="search"]')?.focus();
    };

    return (
        <>
            <a className={partStyles.viewButton} href={network ? `/${network}` : '/'}>
                Go to the home page
            </a>
            <a className={partStyles.viewButton} href="#search" onClick={focusSearch}>
                Search the explorer
            </a>
        </>
    );
}

export function NotFound({ network, doc = globalThis.document }) {
    return (
        <main>
            <HeaderLine title="Page not found" />
            <p>This page does not exist on the XChain Explorer.</p>
            <NotFoundActions network={network} doc={doc} />
        </main>
    );
}
