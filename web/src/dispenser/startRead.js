// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

// How long one read may take, its second try included.
export const READ_MS = 20000;

/**
 * Starts one read and answers the function that cancels it.
 *
 * `onEnd` gets `{ value }`, or null once the read failed or took too long, and nothing after a
 * cancel. The read gets a signal that ends its request; an answer that comes later never counts.
 */
export function startRead(read, onEnd) {
    const controller = new AbortController();
    let open = true;

    function end(answer) {
        if (!open) return;
        open = false;
        clearTimeout(timer);
        onEnd(answer);
    }

    const timer = setTimeout(() => {
        controller.abort();
        end(null);
    }, READ_MS);
    new Promise((resolve) => { resolve(read(controller.signal)); })
        .then((value) => end({ value }), () => end(null));

    return function cancel() {
        open = false;
        clearTimeout(timer);
        controller.abort();
    };
}
