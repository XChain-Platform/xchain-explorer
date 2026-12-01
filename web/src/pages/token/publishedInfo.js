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
 **********************************************************************/

import { safeUrl } from '../../tis/safeUrl.js';

function tisObject(tis) {
    return tis && typeof tis === 'object' && !Array.isArray(tis) ? tis : {};
}

export function publishedInfo(tis, isFilePath) {
    const source = tisObject(tis);
    const website = source.website === undefined
        ? null
        : {
            text: source.website,
            href: safeUrl(source.website, isFilePath),
        };
    const categories = Array.isArray(source.categories)
        ? source.categories
            .filter((entry) => entry &&
                typeof entry.type === 'string' &&
                typeof entry.data === 'string')
            .map(({ type, data }) => ({ type, data }))
        : [];
    const files = Array.isArray(source.files)
        ? source.files.map((entry) => {
            const file = entry && typeof entry === 'object' ? entry : {};
            return {
                title: file.title || file.name,
                name: file.name,
                type: file.type,
            };
        })
        : [];

    return {
        name: typeof source.name === 'string' ? source.name : '',
        description: typeof source.description === 'string' ? source.description : null,
        website,
        categories,
        files,
    };
}

export function fileCountLabel(tis) {
    const files = tisObject(tis).files;
    const count = Array.isArray(files) ? files.length : 0;

    return {
        count,
        unit: count === 1 ? 'file' : 'files',
    };
}
