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
 * XChain Explorer - link card pictures: the picture's place on the card
 *
 * Turns a decoded picture into what the look needs: the picture itself, its
 * soft shadow, and the background made from its own colours.
 *
 ********************************************************************/

'use strict';

const { decodePicture, shrink, toPng } = require('./decode');

const GLOW = { width: 68, height: 40, aspect: 1360 / 790, blur: 2, saturation: 1.7, brightness: 1.15, brightest: 150 };
const SHADOW = { blur: 25, strength: 0.6, step: 10, reach: 75 };

const dataAddress = (pixels) => `data:image/png;base64,${toPng(pixels).toString('base64')}`;

// Keeps what a cover fit would show, on the card's own ground.
function cropForGlow({ data, width, height }, ground) {
    const cropWidth = Math.max(1, Math.min(width, Math.round(height * GLOW.aspect)));
    const cropHeight = Math.max(1, Math.min(height, Math.round(width / GLOW.aspect)));
    const left = (width - cropWidth) >> 1;
    const top = (height - cropHeight) >> 1;
    const out = new Uint8ClampedArray(cropWidth * cropHeight * 4);
    for (let y = 0; y < cropHeight; y += 1) {
        for (let x = 0; x < cropWidth; x += 1) {
            const from = ((y + top) * width + x + left) * 4;
            const to = (y * cropWidth + x) * 4;
            const alpha = data[from + 3] / 255;
            for (let c = 0; c < 3; c += 1) out[to + c] = data[from + c] * alpha + ground[c] * (1 - alpha);
            out[to + 3] = 255;
        }
    }
    return { data: out, width: cropWidth, height: cropHeight };
}

function blurred({ data, width, height }, sigma) {
    const reach = Math.ceil(sigma * 3);
    const weights = [];
    for (let i = -reach; i <= reach; i += 1) weights.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
    const sum = weights.reduce((a, b) => a + b, 0);
    const pass = (source, dx, dy) => {
        const out = new Float32Array(source.length);
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                for (let i = -reach; i <= reach; i += 1) {
                    const sx = Math.min(width - 1, Math.max(0, x + i * dx));
                    const sy = Math.min(height - 1, Math.max(0, y + i * dy));
                    for (let c = 0; c < 3; c += 1) out[(y * width + x) * 4 + c] += source[(sy * width + sx) * 4 + c] * weights[i + reach] / sum;
                }
            }
        }
        return out;
    };
    return pass(pass(Float32Array.from(data), 1, 0), 0, 1);
}

const light = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// A very bright picture is dimmed here, so white text stays readable on it.
function makeGlow(picture, ground) {
    const crop = cropForGlow(picture, ground);
    const small = crop.width >= GLOW.width && crop.height >= GLOW.height ? shrink(crop, GLOW.width, GLOW.height) : crop;
    const soft = blurred(small, GLOW.blur * small.width / GLOW.width);
    const out = new Uint8ClampedArray(soft.length);
    let sum = 0;
    for (let i = 0; i < soft.length; i += 4) {
        const grey = light(soft[i], soft[i + 1], soft[i + 2]);
        for (let c = 0; c < 3; c += 1) soft[i + c] = Math.min(255, Math.max(0, (grey + (soft[i + c] - grey) * GLOW.saturation)) * GLOW.brightness);
        sum += light(soft[i], soft[i + 1], soft[i + 2]);
    }
    const dim = Math.min(1, GLOW.brightest / (sum / (soft.length / 4) || 1));
    for (let i = 0; i < soft.length; i += 4) {
        for (let c = 0; c < 3; c += 1) out[i + c] = soft[i + c] * dim;
        out[i + 3] = 255;
    }
    return { data: out, width: small.width, height: small.height };
}

// Share of a soft edge that lies before the given place.
function softEdge(distance, sigma) {
    const t = 1 / (1 + 0.3275911 * Math.abs(distance) / (sigma * Math.SQRT2));
    const e = Math.exp(-((distance / (sigma * Math.SQRT2)) ** 2));
    const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * e;
    return 0.5 * (1 + Math.sign(distance) * erf);
}

function makeShadow(width, height, x, y) {
    const columns = Math.ceil((width + SHADOW.reach * 2) / SHADOW.step);
    const rows = Math.ceil((height + SHADOW.reach * 2) / SHADOW.step);
    const data = new Uint8ClampedArray(columns * rows * 4);
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < columns; c += 1) {
            const px = (c + 0.5) * SHADOW.step - SHADOW.reach;
            const py = (r + 0.5) * SHADOW.step - SHADOW.reach;
            const across = softEdge(px, SHADOW.blur) - softEdge(px - width, SHADOW.blur);
            const down = softEdge(py, SHADOW.blur) - softEdge(py - height, SHADOW.blur);
            data[(r * columns + c) * 4 + 3] = 255 * SHADOW.strength * across * down;
        }
    }
    return `<image x="${x - SHADOW.reach}" y="${y - SHADOW.reach}" width="${columns * SHADOW.step}" height="${rows * SHADOW.step}" preserveAspectRatio="none" href="${dataAddress({ data, width: columns, height: rows })}"/>`;
}

// A dark drawing on a transparent ground would vanish on the dark card.
function judgeInk({ data }) {
    let clear = 0;
    let ink = 0;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 32) { clear += 1; continue; }
        ink += 1;
        sum += light(data[i], data[i + 1], data[i + 2]);
    }
    const isClear = clear > (clear + ink) * 0.05;
    return { isClear, needsPlate: isClear && sum / (ink || 1) < 70 };
}

/**
 * @param {Uint8Array|null} bytes
 * @param {{box: {width: number, height: number}, ground: number[], card: {width: number, height: number}}} place
 * @returns {{picture: object|null, problem: string|null, heavy: boolean}}
 */
function placePicture(bytes, place) {
    const decoded = decodePicture(bytes, place.box);
    if (decoded.problem) return { picture: null, problem: decoded.problem, heavy: decoded.heavy };
    const { width, height } = decoded;
    const { isClear, needsPlate } = judgeInk(decoded);
    const shadow = isClear && !needsPlate ? '' : makeShadow(width, height, place.card.width - width, Math.round((place.card.height - height) / 2));
    return {
        picture: { width, height, needsPlate, shadow, href: dataAddress(decoded), glow: dataAddress(makeGlow(decoded, place.ground)) },
        problem: null,
        heavy: decoded.heavy,
    };
}

module.exports = { placePicture, dataAddress };
