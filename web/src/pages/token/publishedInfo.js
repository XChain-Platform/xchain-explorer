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
import { filePage } from './filePage.js';

const START_LINES = 40;
const START_CHARS = 4000;

// The part of a description shown at first: all of it, unless it is very long.
export function descriptionStart(text) {
    let end = Math.min(text.length, START_CHARS);
    let lines = 0;
    for (const { index } of text.slice(0, end).matchAll(/\r\n?|[\n\v\f\u0085\u2028\u2029]/g)) {
        lines += 1;
        if (lines === START_LINES) {
            end = index;
            break;
        }
    }
    // Never cuts a character that takes two code units in half.
    if (end < text.length && /[\ud800-\udbff]/.test(text[end - 1])) end -= 1;
    return text.slice(0, end);
}

function tisObject(tis) {
    return tis && typeof tis === 'object' && !Array.isArray(tis) ? tis : {};
}

export function publishedInfo(tis, isFilePath, coin) {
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
        href: filePage(file.data_ref, coin),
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
