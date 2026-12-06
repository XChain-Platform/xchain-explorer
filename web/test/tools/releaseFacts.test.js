// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseFacts } from '../../tools/releaseFacts.mjs';

const release = {
    tag_name: 'v2.4.0',
    html_url: 'https://github.com/XChain-Platform/xchain-node/releases/tag/v2.4.0',
    published_at: '2026-11-24T17:32:00Z',
};
const organization = { public_repos: 23 };

function reply(body, { ok = true, status = 200 } = {}) {
    return { ok, status, json: vi.fn(async () => body) };
}

afterEach(() => {
    vi.useRealTimers();
});

describe('releaseFacts', () => {
    it('parses the latest release and repository count', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(reply(release))
            .mockResolvedValueOnce(reply(organization));

        await expect(releaseFacts({ fetch, env: {} })).resolves.toEqual({
            tag: 'v2.4.0',
            url: 'https://github.com/XChain-Platform/xchain-node/releases/tag/v2.4.0',
            publishedAt: '2026-11-24T17:32:00Z',
            repos: 23,
        });
        expect(fetch).toHaveBeenNthCalledWith(
            1,
            'https://api.github.com/repos/XChain-Platform/xchain-node/releases/latest',
            { signal: expect.any(AbortSignal) },
        );
        expect(fetch).toHaveBeenNthCalledWith(
            2,
            'https://api.github.com/orgs/XChain-Platform',
            { signal: expect.any(AbortSignal) },
        );
    });

    it('returns null when a fetch rejects', async () => {
        const fetch = vi.fn().mockRejectedValue(new Error('offline'));

        await expect(releaseFacts({ fetch, env: {} })).resolves.toBeNull();
    });

    it('returns null for a non-200 response', async () => {
        const fetch = vi.fn().mockResolvedValue(reply({}, { ok: false, status: 503 }));

        await expect(releaseFacts({ fetch, env: {} })).resolves.toBeNull();
    });

    it('returns null after the request timeout', async () => {
        vi.useFakeTimers();
        const fetch = vi.fn(() => new Promise(() => {}));

        const result = releaseFacts({ fetch, env: {} });
        await vi.advanceTimersByTimeAsync(5_000);

        await expect(result).resolves.toBeNull();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('returns null when tag_name is missing', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(reply({ ...release, tag_name: undefined }))
            .mockResolvedValueOnce(reply(organization));

        await expect(releaseFacts({ fetch, env: {} })).resolves.toBeNull();
    });

    it('does not fetch when VITEST is set', async () => {
        const fetch = vi.fn();

        await expect(releaseFacts({ fetch, env: { VITEST: 'true' } })).resolves.toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('does not fetch when release facts are disabled', async () => {
        const fetch = vi.fn();

        await expect(releaseFacts({
            fetch,
            env: { XCHAIN_RELEASE_FACTS: 'off' },
        })).resolves.toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });
});
