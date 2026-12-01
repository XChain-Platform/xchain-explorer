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

export const FRAME_SANDBOX = 'allow-scripts allow-popups allow-forms allow-modals allow-presentation';
export const MIN_HEIGHT = 50;
export const MAX_HEIGHT = 20000;
export const MAX_RESIZES = 25;

export function buildSandboxedContentDoc(html){
    const shim = '<scr' + 'ipt>(function(){var last=null;'
        + 'function post(){try{var h=document.documentElement.scrollHeight;'
        + 'if(h===last)return;last=h;'
        + 'parent.postMessage({type:"xchain-iframe-height",height:h},"*");}catch(e){}}'
        + 'window.addEventListener("load",post);'
        + 'window.addEventListener("resize",post);'
        + '[100,250,500,1000,2000].forEach(function(t){setTimeout(post,t);});'
        + 'if(window.ResizeObserver){try{new ResizeObserver(post).observe(document.body);}catch(e){}}'
        + '})();</scr' + 'ipt>';
    return '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body>'
        + String(html) + shim + '</body></html>';
}

export function customContentHeightToApply(state, reported){
    if(typeof reported !== 'number' || !isFinite(reported)) return null;
    if(state.applied >= MAX_RESIZES) return null;
    const next = Math.round(Math.min(Math.max(reported, MIN_HEIGHT), MAX_HEIGHT));
    if(state.height !== null && Math.abs(next - state.height) < 2) return null;
    state.height = next;
    state.applied++;
    return next;
}

export function heightFromMessage(event, frameWindow){
    if(event.source !== frameWindow || !event.data || event.data.type !== 'xchain-iframe-height') return null;
    return event.data.height;
}
