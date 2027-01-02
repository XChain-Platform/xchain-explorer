/*********************************************************************
 *
 * Copyright © 2025–2027 Dankest, LLC
 * Based on XChain Platform by Dankest, LLC – https://dankest.llc
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * This file is part of XChain Platform. Licensed under the GNU Affero
 * General Public License v3.0 or later; see LICENSE.md. A commercial
 * license (without AGPL source-disclosure terms) is available -
 * contact legal@dankest.llc.
 *
 **********************************************************************
 *
 * XChain Explorer - link card pictures: checking a stranger's picture
 *
 * XChain Explorer - link card pictures: the drawing library
 *
 * Starts the SVG drawing library once and hands it exactly the fonts a drawing
 * uses. It never looks at the fonts of the machine and resolves no address.
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const { initWasm, Resvg } = require('@resvg/resvg-wasm');
const { font } = require('./fonts');

const ready = initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));

const MEASURE_SIZE = 100;

function open(svg, fonts) {
    return new Resvg(svg, { font: { loadSystemFonts: false, fontBuffers: [...fonts].map((key) => font(key).bytes) } });
}

/** Draws an SVG and returns its plain pixels. */
function render(svg, fonts) {
    const drawing = open(svg, fonts);
    let image;
    try {
        image = drawing.render();
        return image.pixels;
    } finally {
        image?.free();
        drawing.free();
    }
}

/** Width of a run after shaping, in parts of the font size. Zero when nothing is drawn. */
function shapedWidth(key, escapedText) {
    const { family, weight } = font(key);
    const drawing = open(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text font-family="${family}" font-weight="${weight}" font-size="${MEASURE_SIZE}">${escapedText}</text></svg>`, [key]);
    try {
        const box = drawing.getBBox();
        const width = box ? (box.x + box.width) / MEASURE_SIZE : 0;
        box?.free();
        return width;
    } finally {
        drawing.free();
    }
}

module.exports = { ready, render, shapedWidth };
