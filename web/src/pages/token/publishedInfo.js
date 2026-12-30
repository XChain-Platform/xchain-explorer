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
import { MAX_CATEGORIES, MAX_FILES, textValue, tisEntries, tisListNotice } from '../../tis/tisFields.js';

function tisObject(tis) {
    return tis && typeof tis === 'object' && !Array.isArray(tis) ? tis : {};
}

export function publishedInfo(tis, isFilePath) {
    const source = tisObject(tis);
    const websiteText = textValue(source.website, true);
    const website = websiteText === undefined
        ? null
        : {
            text: websiteText,
            href: safeUrl(websiteText, isFilePath),
        };
    const categories = tisEntries(source.categories, MAX_CATEGORIES)
        .filter((entry) => typeof entry.type === 'string' && typeof entry.data === 'string')
        .map(({ type, data }) => ({ type, data }));
    const files = tisEntries(source.files, MAX_FILES).map((file) => ({
        title: textValue(file.title, true) || textValue(file.name, true),
        name: textValue(file.name, true),
        type: textValue(file.type, true),
    }));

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
    const count = tisEntries(files, MAX_FILES).length;
    const notice = tisListNotice(tis, 'files');

    return {
        count,
        unit: count === 1 ? 'file' : 'files',
        ...(notice ? { notice } : {}),
    };
}
