// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

export const TEXT_LIMIT = 256 * 1024;
// One transaction stores at most 390,000 bytes (ENVELOPE_MAX_PAYLOAD), so only a multipart picture waits for a click.
export const IMAGE_LIMIT = 10 * 1024 * 1024;

export function fileLabel(value) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}]/gu, (character) => (
        `\\u{${character.codePointAt(0).toString(16).toUpperCase()}}`
    ));
}

export function downloadName(value) {
    const name = (typeof value === 'string' ? value : '')
        .replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}]/gu, '')
        .replace(/[<>:"/\\|?*]/g, '_').replace(/^[. ]+|[. ]+$/g, '');
    const encoder = new TextEncoder();
    const suffix = name.match(/\.[^.]+$/u)?.[0] ?? '';
    const reserved = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(name) ? '_' : '';
    const tooLong = encoder.encode(name).length + reserved.length > 200;
    const tail = tooLong ? `…${suffix}` : '';
    const budget = Math.max(0, 200 - encoder.encode(tail).length - reserved.length);
    let bounded = '';
    let bytes = 0;
    for (const character of tooLong && suffix ? name.slice(0, -suffix.length) : name) {
        bytes += encoder.encode(character).length;
        if (bytes > budget) break;
        bounded += character;
    }
    return reserved + bounded + tail || 'file';
}

export function fileMime(value) {
    return typeof value === 'string' ? value.split(';', 1)[0].trim().toLowerCase() : '';
}

export function mediaKind(type) {
    if (/^image\/(png|jpeg|gif|webp|avif)$/.test(type)) return 'image';
    if (/^video\/(mp4|webm|ogg|mpeg|quicktime)$/.test(type)) return 'video';
    if (/^audio\/(mpeg|mp3|mp4|aac|ogg|wav|x-wav|wave|flac|webm)$/.test(type)) return 'audio';
    return null;
}

export function textPreview(bytes, type, truncated = false) {
    try {
        const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
        const text = decoder.decode(bytes, { stream: truncated });
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/u.test(text)) return null;
        return text;
    } catch { return null; }
}

// Right-to-left letters and the invisible marks that change the writing direction.
export const TWO_WAY = /[\u0590-\u08ff\u200e\u200f\u202a-\u202e\u2066-\u2069\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;

// Browsers can freeze for many seconds laying out one long block that mixes
// writing directions, so such a text is cut into short blocks, at line ends if it has any.
export function textBlocks(text) {
    if (text.length <= 4096 || !TWO_WAY.test(text)) return [text];
    return text.match(/[^]{0,4095}\n|[^]{1,4096}/gu);
}

function indexValue(value) {
    return /^(0|[1-9][0-9]*)$/.test(String(value ?? '')) && Number.isSafeInteger(Number(value));
}

export function fileDescriptor(action) {
    if (action.status !== 'valid' || !indexValue(action.action_index)) return { state: 'invalid' };
    if (action.file_part) return {
        state: 'part',
        manifest: indexValue(action.file_part.manifest_action_index) ? action.file_part.manifest_action_index : null,
    };
    const multipart = action.multipart;
    const total = multipart?.total_bytes;
    const size = total != null && Number.isSafeInteger(Number(total)) && Number(total) >= 0 ? Number(total) : null;
    const descriptor = {
        index: action.action_index,
        name: fileLabel(action.name) || 'File',
        title: fileLabel(action.title),
        type: fileMime(action.type),
        typeLabel: fileLabel(action.type) || 'Unknown type',
        filename: downloadName(action.name),
        size,
        large: (Boolean(multipart) || Number(action.action_format) === 1) && (size === null || size > IMAGE_LIMIT),
        token: fileLabel(action.gate_ticker),
        minimum: fileLabel(String(action.gate_min_amount ?? '')),
    };
    if (multipart?.status === 'mismatch') return { ...descriptor, state: 'mismatch' };
    if (multipart && multipart.status !== 'complete') return {
        ...descriptor, state: 'incomplete', received: count(multipart.parts_received), total: count(multipart.total_parts),
    };
    return { ...descriptor, state: action.gate_ticker ? 'gated' : 'ready' };
}

function count(value) {
    return Number.isSafeInteger(Number(value)) && Number(value) >= 0 ? Number(value) : 0;
}

export function fileFailure(status, body) {
    if (body?.code === 'FILE_INCOMPLETE') return {
        state: 'incomplete', received: count(body.parts_received), total: count(body.total_parts),
    };
    if (body?.code === 'FILE_NO_CONTENT') return { state: 'absent' };
    if (body?.code === 'FILE_ASSEMBLY_MISMATCH') return { state: 'mismatch' };
    if (status === 400) return { state: 'invalid' };
    return { state: 'error' };
}
