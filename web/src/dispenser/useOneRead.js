// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useEffect, useRef, useState } from 'react';

import { startRead } from './startRead.js';

/**
 * Runs `read` once for every `subject`, an object of its own, as soon as it is `needed`.
 *
 * `value` is null until the answer is there and after a read that failed. `loading` tells that it
 * is still on its way. Another subject ends the read for the one before.
 */
export function useOneRead(subject, needed, read) {
    const [answer, setAnswer] = useState({ subject: null, value: null });
    const latest = useRef(read);
    latest.current = read;
    const loading = needed && answer.subject !== subject;

    useEffect(() => (loading
        ? startRead(latest.current, (end) => setAnswer({ subject, value: end?.value ?? null }))
        : undefined), [loading, subject]);

    return { value: answer.subject === subject ? answer.value : null, loading };
}
