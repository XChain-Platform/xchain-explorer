// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

import { baseOf, networkOf } from '../api/networks.js';

const MINUTE = 60;
// The normal minutes from one block to the next.
const BLOCK_MINUTES = Object.freeze({ BTC: 10, LTC: 2.5, DOGE: 1 });
// With fewer blocks left a payment may not be confirmed in time.
const TIGHT_BLOCKS = 1.5;
// A block's time runs at most two hours ahead, and a dispenser closes one hour after it. More
// than that left means a wrong clock.
const MOST_MINUTES = 180;

function about(count, noun) {
    return `about ${count} ${noun}${count === 1 ? '' : 's'}`;
}

/**
 * Counts down to the end of a dispenser that is closing, or answers null where nobody can.
 *
 * It closes with the first block whose time is later than `closes_after`. Testnet counts that in
 * the median time of older blocks, which runs far behind the clock, so there it has no countdown.
 */
function countdown(row, coin) {
    const pace = networkOf(coin) === 'testnet' ? null : BLOCK_MINUTES[baseOf(coin)];
    const end = Number((row?.state?.closing ?? row?.closing)?.closes_after);
    if (!pace || !(end > 0)) return null;
    const seconds = end - (Date.now() / 1000);
    const minutes = Math.ceil(seconds / MINUTE);
    if (minutes > MOST_MINUTES) return null;
    return {
        end,
        over: seconds <= 0,
        tight: seconds < TIGHT_BLOCKS * pace * MINUTE,
        minutes,
        blocks: Math.ceil(minutes / pace),
        // Some browsers put a narrow space before AM and PM.
        clock: new Date(end * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
            .replace(/\s/g, ' '),
    };
}

// Tells that the time is over. The next block can still carry an earlier time, and then the
// dispenser stays open a little longer, so nobody can name the block that closes it.
export function timeIsOver(row, coin) {
    return countdown(row, coin)?.over === true;
}

const ANY_BLOCK = 'It can close with any of the next blocks.';
export const TIME_OVER_TEXT = `This dispenser is closing. ${ANY_BLOCK}`;

function when(left) {
    return `${about(left.minutes, 'minute')} (${about(left.blocks, 'more block')}), around ${left.clock}. `;
}

// Says when a closing dispenser closes and what a payment does until then. `index` names it
// where other dispensers stand beside it.
export function closingText(row, coin, index = null) {
    const name = index === null ? 'This dispenser' : `Dispenser #${index}`;
    const there = index === null ? '' : ' there';
    const left = countdown(row, coin);
    if (!left) return `${name} is closing. A payment confirmed after it closes buys nothing${there}.`;
    const late = `A payment sent now may come too late and then buys nothing${there}.`;
    if (left.over) return `${name} is closing. ${ANY_BLOCK} ${late}`;
    return `${name} is closing. It closes in ${when(left)}`
        + (left.tight
            ? `Little time is left. ${late}`
            : `Until then you can still buy${there}. A payment confirmed after that buys nothing${there}.`);
}

// Says the same in one sentence for several: when the first of them closes, or nothing about
// the time unless it is known of all. `names` names them.
export function severalClosingText(names, rows, coin) {
    const known = rows.map((row) => countdown(row, coin));
    const late = 'A payment sent now may come too late and then buys nothing there.';
    if (!known.every(Boolean)) return `${names} are closing. A payment confirmed after they close buys nothing there.`;
    const first = known.reduce((left, right) => (right.end < left.end ? right : left));
    return `${names} are closing. The first closes in ${when(first)}`
        + (first.tight
            ? `Little time is left. ${late}`
            : 'A payment confirmed after one closes buys nothing there.');
}

// Says the same in a few words.
export function closingBadge(row, coin) {
    const left = countdown(row, coin);
    if (!left) return 'Closing';
    return left.over ? 'Can close with any block' : `Closing, about ${left.minutes} min`;
}
