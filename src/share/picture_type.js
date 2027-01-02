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
 *
 **********************************************************************
 *
 * XChain Explorer - what a picture really is, by its first bytes
 *
 * The declared type is a stranger's claim. Only the four formats a card draws
 * are named here; SVG and HTML are never among them.
 *
 ********************************************************************/

'use strict';

const ascii = (bytes, from, to) => bytes.toString('latin1', from, to);

/**
 * @param {Buffer} bytes
 * @returns {'image/png'|'image/jpeg'|'image/gif'|'image/webp'|null}
 */
function pictureType(bytes){
    if(!Buffer.isBuffer(bytes) || bytes.length < 16) return null;
    if(ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
    if(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if(/^GIF8[79]a$/.test(ascii(bytes, 0, 6))) return 'image/gif';
    if(ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return 'image/webp';
    return null;
}

module.exports = { pictureType };
