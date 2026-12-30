// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { TEXT_LIMIT, fileFailure, textPreview } from './fileContent.js';

async function refusal(response) {
    let body;
    try { body = await response.json(); } catch { body = null; }
    return fileFailure(response.status, body);
}

export async function explainMediaFailure(url, fetchFile) {
    try {
        const response = await fetchFile(url, {
            credentials: 'same-origin', redirect: 'error', headers: { Range: 'bytes=0-0' },
        });
        if (!response.ok) return await refusal(response);
        await response.body?.cancel();
        return { state: 'unsupported' };
    } catch { return { state: 'error' }; }
}

export async function loadFileContent(file, url, { signal, fetchFile = globalThis.fetch } = {}) {
    signal?.throwIfAborted();
    const response = await fetchFile(url, {
        signal, credentials: 'same-origin', redirect: 'error',
        headers: { Range: `bytes=0-${TEXT_LIMIT - 1}` },
    });
    signal?.throwIfAborted();
    if (!response.ok) return refusal(response);
    const length = response.headers.get('Content-Length');
    const range = response.headers.get('Content-Range');
    const total = range?.match(/^bytes 0-\d+\/(\d+)$/)?.[1] ?? length;
    const size = total !== null && total !== undefined && Number.isSafeInteger(Number(total))
        ? Number(total) : null;
    const stored = response.headers.get('X-XChain-Stored-Form');
    if (stored === 'encrypted' || stored === 'compressed') {
        await response.body?.cancel();
        return { state: 'unsupported', size };
    }
    if (!response.body?.getReader) throw new Error('File stream unavailable');
    const reader = response.body.getReader();
    const bytes = new Uint8Array(TEXT_LIMIT);
    let received = 0;
    let truncated = false;
    try {
        while (true) {
            signal?.throwIfAborted();
            const { done, value } = await reader.read();
            if (done) break;
            const take = Math.min(value.length, TEXT_LIMIT - received);
            bytes.set(value.subarray(0, take), received);
            received += take;
            if (received === TEXT_LIMIT) {
                truncated = size === null || size > TEXT_LIMIT || value.length > take;
                break;
            }
        }
    } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
    }
    signal?.throwIfAborted();
    if (received === 0) return { state: 'empty', size: 0 };
    truncated ||= size !== null && size > TEXT_LIMIT;
    if (file.type === 'application/pdf' && new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-') {
        return { state: 'unsupported', size };
    }
    const text = textPreview(bytes.subarray(0, received), file.type, truncated);
    return text === null ? { state: 'unsupported', size }
        : { state: 'text', text, truncated, size: truncated ? size : received };
}
