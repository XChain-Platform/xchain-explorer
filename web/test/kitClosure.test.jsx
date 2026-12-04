// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Tabs } from '@xchain-wallet/core/ui/Tabs.jsx';
import { SegmentedControl } from '@xchain-wallet/core/ui/SegmentedControl.jsx';
import { ChainBadge } from '@xchain-wallet/core/ui/ChainBadge.jsx';
import { AssetMark } from '@xchain-wallet/core/ui/AssetMark.jsx';
import { AddressText } from '@xchain-wallet/core/ui/AddressText.jsx';
import { Skeleton } from '@xchain-wallet/core/ui/Skeleton.jsx';
import { StatusMessage } from '@xchain-wallet/core/ui/StatusMessage.jsx';
import { EmptyState } from '@xchain-wallet/core/ui/EmptyState.jsx';
import { Button } from '@xchain-wallet/core/ui/Button.jsx';
import { Input } from '@xchain-wallet/core/ui/Input.jsx';

const testDir = dirname(fileURLToPath(import.meta.url));
const webDir = join(testDir, '..');
let buildDir;

afterEach(cleanup);

describe('wallet kit closure', () => {
    beforeAll(async () => {
        buildDir = await mkdtemp(join(tmpdir(), 'explorer-kit-closure-'));
        execFileSync(
            process.execPath,
            [join(webDir, 'tools/run.mjs'), 'build', '--outDir', buildDir, '--emptyOutDir'],
            { cwd: join(webDir, '..'), stdio: 'pipe' },
        );
    }, 300000);

    it('mounts every kit component the explorer uses by per-file import', () => {
        const onChange = vi.fn();
        const descriptor = {
            id: 'bitcoin-testnet',
            coin: 'TBTC',
            color: '#1A74A8',
            displayName: 'Bitcoin Testnet',
        };
        const view = render(
            <div>
                <Tabs items={[{ id: 'one', label: 'One' }]} value="one" onChange={onChange} />
                <SegmentedControl
                    items={[{ id: 'one', label: 'One' }]}
                    value="one"
                    onChange={onChange}
                />
                <ChainBadge descriptor={descriptor} showName />
                <AssetMark chainId="bitcoin-testnet" tick="XCHAIN" />
                <AddressText address="tb1q000000000000000000000000000000000000000" fit={false} />
                <Skeleton ariaLabel="Loading" />
                <StatusMessage>Ready</StatusMessage>
                <EmptyState title="No results" body="Try another search." />
                <Button icon={null}>Search</Button>
                <Input label="Query" defaultValue="XCHAIN" />
            </div>,
        );

        expect(view.getByText('Bitcoin Testnet')).toBeTruthy();
        expect(view.getByLabelText('Query')).toBeTruthy();
        expect(view.getByRole('status', { name: 'Loading' })).toBeTruthy();
    });

    it('keeps registry, crypto, and flows modules out of the build', async () => {
        const buildInfo = JSON.parse(await readFile(join(buildDir, 'build-info.json'), 'utf8'));
        expect(buildInfo.kitModules).toEqual(expect.any(Array));
        expect(buildInfo.kitModules).not.toContain('ui/index.js');
        expect(buildInfo.kitModules.filter((path) => /(^|\/)(registry|crypto|flows)\//.test(path)))
            .toEqual([]);
    });
});
