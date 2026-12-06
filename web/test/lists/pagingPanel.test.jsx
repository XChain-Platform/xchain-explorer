// Copyright © 2025-2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC - https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ListTab } from '../../src/lists/ListTab.jsx';
import styles from '../../src/lists/listTab.module.css';

afterEach(cleanup);

const stylesheet = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../src/lists/listTab.module.css'),
    'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

function declarationsFor(selector) {
    return [...stylesheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .find(([, candidate]) => candidate.trim() === selector)?.[2] ?? '';
}

describe('ListTab paging panel', () => {
    it('contains paging bars and the table inside an edge-to-edge panel', () => {
        render(
            <ListTab
                subject="token"
                params={{ COIN: 'TBTC' }}
                count={1}
                response={{ total: 1, data: [['A']] }}
                columns={[{ label: 'Value' }]}
                tab={{ key: 'holders', label: 'Holders', endpoint: 'tokenHolders' }}
            />,
        );

        expect(screen.getByRole('tabpanel').classList.contains(styles.listPanel)).toBe(true);
        expect(declarationsFor('.listPanel')).toContain('padding: 0');
        expect(declarationsFor('.panelTop + .pagingBar')).toContain('border-bottom');
        expect(declarationsFor('.tableWrapper + .pagingBar')).toContain('border-top');
        expect(declarationsFor('.pagingBar')).not.toContain('background');
    });
});
