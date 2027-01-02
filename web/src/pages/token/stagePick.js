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

import { isIconEntry } from '../../tis/iconEntry.js';
import { MAX_FILES, textValue, tisEntries } from '../../tis/tisFields.js';

function unlockedEntries(value, limit) {
  return tisEntries(value, limit).filter((entry) => !entry.locked);
}

export function pickStage(tis) {
  const source = tis && typeof tis === 'object' ? tis : {};
  const all = unlockedEntries(source.images);
  const pictures = all.filter((image) => !isIconEntry(image));
  const images = pictures.length > 0 ? pictures : all;
  const preferredPosterIndex = images.findIndex(
    (image) => !/icon/i.test(`${textValue(image.name, true) ?? ''} ${textValue(image.title, true) ?? ''}`),
  );
  const posterIndex = preferredPosterIndex === -1 && images.length > 0 ? 0 : preferredPosterIndex;
  const poster = posterIndex === -1 ? null : images[posterIndex];
  const thumbnails = images.filter((_, index) => index !== posterIndex);

  if (typeof source.html === 'string' && source.html.length > 0) {
    return {
      kind: 'html',
      item: { html: source.html },
      poster,
      thumbnails,
    };
  }

  const htmlFile = unlockedEntries(source.files, MAX_FILES).find((file) => file.type === 'text/html');
  if (htmlFile) {
    return { kind: 'html', item: htmlFile, poster, thumbnails };
  }

  const video = unlockedEntries(source.video)[0];
  if (video) {
    return { kind: 'video', item: video, poster, thumbnails };
  }

  const audio = unlockedEntries(source.audio)[0];
  if (audio) {
    return { kind: 'audio', item: audio, poster, thumbnails };
  }

  if (poster) {
    return { kind: 'image', item: poster, poster, thumbnails };
  }

  return { kind: null, item: null, poster, thumbnails };
}
