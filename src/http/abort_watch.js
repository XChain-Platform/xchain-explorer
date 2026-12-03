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
 ********************************************************************/

'use strict';

function watchAbort(res){
    let closed = Boolean(res.destroyed);
    let released = false;
    const onClose = () => { closed = true; };
    if(typeof res.once === 'function') res.once('close', onClose);
    const releaseHold = typeof res.holdSlot === 'function' ? res.holdSlot() : () => {};
    return {
        isAborted: () => closed || Boolean(res.destroyed) || Boolean(res.abortSignal && res.abortSignal.aborted),
        release: () => {
            if(released) return;
            released = true;
            if(typeof res.off === 'function') res.off('close', onClose);
            releaseHold();
        }
    };
}

module.exports = { watchAbort };
