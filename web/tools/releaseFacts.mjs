// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

const RELEASE_URL = 'https://api.github.com/repos/XChain-Platform/xchain-node/releases/latest';
const ORGANIZATION_URL = 'https://api.github.com/orgs/XChain-Platform';
const TIMEOUT_MS = 5_000;

async function fetchJson(url, fetch) {
    const controller = new AbortController();
    let timeout;
    const timeoutPromise = new Promise((_, reject) => {
        timeout = setTimeout(() => {
            controller.abort();
            reject(new Error('GitHub request timed out'));
        }, TIMEOUT_MS);
    });
    try {
        const response = await Promise.race([
            fetch(url, { signal: controller.signal }),
            timeoutPromise,
        ]);
        if (!response.ok || response.status !== 200) {
            throw new Error(`GitHub returned ${response.status}`);
        }
        return await response.json();
    } finally {
        clearTimeout(timeout);
    }
}

export async function releaseFacts({ fetch = globalThis.fetch, env = process.env } = {}) {
    if (env.VITEST !== undefined || env.XCHAIN_RELEASE_FACTS === 'off') return null;

    try {
        const [release, organization] = await Promise.all([
            fetchJson(RELEASE_URL, fetch),
            fetchJson(ORGANIZATION_URL, fetch),
        ]);
        const fieldsAreValid = [release.tag_name, release.html_url, release.published_at]
            .every((field) => typeof field === 'string' && field.length > 0);
        if (!fieldsAreValid || !Number.isInteger(organization.public_repos)) return null;
        return {
            tag: release.tag_name,
            url: release.html_url,
            publishedAt: release.published_at,
            repos: organization.public_repos,
        };
    } catch {
        return null;
    }
}
