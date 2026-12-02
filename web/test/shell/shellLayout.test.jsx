// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/App.jsx';
import styles from '../../src/shell/layout.module.css';

const config = {
    defaultNetwork: 'testnet',
    legacyBase: 'https://legacy.example',
    theme: {},
};

function RoutePage() {
    return <main data-testid="route-page">Short page</main>;
}

afterEach(cleanup);

describe('app shell layout', () => {
    it('gives the outer shell and routed content their full-height layout classes', () => {
        window.history.replaceState(null, '', '/testnet');
        render(<App config={config} routes={{ home: RoutePage }} />);

        const content = screen.getByTestId('route-page').parentElement;
        expect(content.classList.contains(styles.container)).toBe(true);
        expect(content.classList.contains(styles.content)).toBe(true);
        expect(content.parentElement.classList.contains(styles.shell)).toBe(true);
    });
});
