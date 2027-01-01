// SPDX-License-Identifier: AGPL-3.0-or-later

// Leave ample room for metadata while bounding decoding, parsing and hashing work.
export const MAX_METADATA_BYTES = 2 * 1024 * 1024;
// Hundreds of attachments allow large collections without unbounded page nodes or requests.
export const MAX_FILES = 256;
export const MAX_MEDIA = 256;
// Taxonomies need much less space than attachment collections.
export const MAX_CATEGORIES = 128;
// Keep legacy URL extraction and HTML parsing bounded even for prose-heavy metadata.
export const MAX_LEGACY_DESCRIPTION_CHARS = 128 * 1024;

export const TRUNCATED_TIS_LISTS = Symbol('truncatedTisLists');

function listLimit(key) {
    return key === 'categories' ? MAX_CATEGORIES : key === 'files' ? MAX_FILES : MAX_MEDIA;
}

export function markTisListTruncated(tis, key) {
    tis[TRUNCATED_TIS_LISTS] = { ...tis[TRUNCATED_TIS_LISTS], [key]: true };
}

export function tisListNotice(tis, key) {
    const limit = listLimit(key);
    return tis?.[TRUNCATED_TIS_LISTS]?.[key]
        || (Array.isArray(tis?.[key]) && tis[key].length > limit)
        ? `first ${limit} shown`
        : '';
}

export function textValue(value, numbers = false) {
    if (typeof value === 'string') return value;
    return numbers && typeof value === 'number' && Number.isFinite(value)
        ? String(value)
        : undefined;
}

export function tisEntries(value, limit = MAX_MEDIA) {
    return Array.isArray(value)
        ? value.slice(0, limit).filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
        : [];
}

export function mediaLabel(item) {
    return textValue(item?.title, true) || textValue(item?.name, true) || '';
}

export function limitTisLists(tis) {
    const bounded = { ...tis };
    for (const key of ['files', 'images', 'audio', 'video', 'contacts', 'social', 'dns', 'categories']) {
        if (Array.isArray(tis?.[key])) {
            const limit = listLimit(key);
            if (tis[key].length > limit) markTisListTruncated(bounded, key);
            bounded[key] = tisEntries(tis[key], limit);
        }
    }
    return bounded;
}
