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

import { describe, expect, it } from 'vitest';

import { pickStage } from '../../src/pages/token/stagePick.js';

describe('pickStage', () => {
  const fixtures = [
    {
      name: 'html',
      tis: { html: '<p>Token page</p>' },
      kind: 'html',
      item: { html: '<p>Token page</p>' },
    },
    {
      name: 'video',
      tis: { video: [{ name: 'trailer.mp4' }] },
      kind: 'video',
      item: { name: 'trailer.mp4' },
    },
    {
      name: 'audio',
      tis: { audio: [{ name: 'theme.mp3' }] },
      kind: 'audio',
      item: { name: 'theme.mp3' },
    },
    {
      name: 'image only',
      tis: { images: [{ name: 'cover.png' }] },
      kind: 'image',
      item: { name: 'cover.png' },
    },
  ];

  it.each(fixtures)('picks the $name fixture', ({ tis, kind, item }) => {
    expect(pickStage(tis)).toMatchObject({ kind, item });
  });

  it('gives inline html priority over an html file and video', () => {
    const htmlFile = { type: 'text/html', name: 'page.html' };
    const result = pickStage({
      html: 'https://example.test/token.html',
      files: [htmlFile],
      video: [{ name: 'trailer.mp4' }],
    });

    expect(result).toMatchObject({
      kind: 'html',
      item: { html: 'https://example.test/token.html' },
    });
  });

  it('gives an html file priority over video', () => {
    const htmlFile = { type: 'text/html', name: 'page.html' };
    const result = pickStage({
      files: [{ type: 'text/plain' }, htmlFile],
      video: [{ name: 'trailer.mp4' }],
    });

    expect(result).toMatchObject({ kind: 'html', item: htmlFile });
  });

  it('skips a locked video and picks audio', () => {
    const audio = { name: 'theme.mp3' };
    const result = pickStage({
      video: [{ name: 'private.mp4', locked: true }],
      audio: [audio],
    });

    expect(result).toMatchObject({ kind: 'audio', item: audio });
  });

  it('never picks locked entries from any media array', () => {
    const visibleImage = { name: 'cover.png' };
    const result = pickStage({
      files: [{ type: 'text/html', locked: 1 }],
      video: [{ name: 'private.mp4', locked: true }],
      audio: [{ name: 'private.mp3', locked: 'yes' }],
      images: [{ name: 'private.png', locked: {} }, visibleImage],
    });

    expect(result).toEqual({
      kind: 'image',
      item: visibleImage,
      poster: visibleImage,
      thumbnails: [],
    });
  });

  it('passes over an icon-named image for the poster and keeps it as a thumbnail', () => {
    const icon = { name: 'token-icon.png' };
    const cover = { name: 'cover.png', title: 'Token cover' };
    const result = pickStage({ images: [icon, cover] });

    expect(result).toMatchObject({
      kind: 'image',
      item: cover,
      poster: cover,
      thumbnails: [icon],
    });
  });

  it('uses the first image as poster when every image is an icon', () => {
    const first = { name: 'icon.png' };
    const second = { title: 'Alternate icon' };
    const result = pickStage({ images: [first, second] });

    expect(result).toMatchObject({
      kind: 'image',
      item: first,
      poster: first,
      thumbnails: [second],
    });
  });

  const art = { type: 'large', name: 'Card' };
  const icon = { type: 'icon', size: '256x256', name: 'icon' };

  it.each([
    icon,
    { type: 'ICON', name: 'Card' },
    { name: 'icon' },
    { name: ' Icon 64x64 ' },
    { title: 'ICON-256' },
    { type: 'thumb', name: 'icon_48px' },
  ])('shows an icon neither as the poster nor as a thumbnail %#', (entry) => {
    expect(pickStage({ images: [entry, art] })).toEqual({
      kind: 'image', item: art, poster: art, thumbnails: [],
    });
  });

  it.each(['standard', 'large', 'hires'])('keeps a %s picture named icon', (type) => {
    const picture = { type, name: 'icon' };

    expect(pickStage({ images: [art, picture] }).thumbnails).toEqual([picture]);
  });

  it('keeps a large picture whose title only starts with icon', () => {
    const moment = { type: 'large', title: 'Iconic moment' };

    expect(pickStage({ images: [art, icon, moment] }).thumbnails).toEqual([moment]);
    expect(pickStage({ images: [icon, moment] })).toMatchObject({ item: moment, thumbnails: [] });
  });

  it('keeps further real pictures below the main picture', () => {
    const more = [{ type: 'standard', name: 'Back' }, { type: 'hires', name: 'Print' }];

    expect(pickStage({ images: [art, icon, ...more] }).thumbnails).toEqual(more);
  });

  it('leaves a token with only icons as it was', () => {
    const second = { type: 'icon', name: 'Small' };

    expect(pickStage({ images: [icon, second] })).toEqual({
      kind: 'image', item: second, poster: second, thumbnails: [icon],
    });
    expect(pickStage({ images: [icon] })).toEqual({
      kind: 'image', item: icon, poster: icon, thumbnails: [],
    });
  });

  it.each([
    ['video', { video: [{ name: 'clip.mp4' }] }],
    ['audio', { audio: [{ name: 'theme.mp3' }] }],
    ['html', { html: '<p>Token page</p>' }],
  ])('drops the icon on a %s token', (kind, media) => {
    expect(pickStage({ ...media, images: [icon, art] })).toMatchObject({
      kind, poster: art, thumbnails: [],
    });
  });

  it.each([null, {}])('handles an empty input %#', (tis) => {
    expect(pickStage(tis)).toEqual({
      kind: null,
      item: null,
      poster: null,
      thumbnails: [],
    });
  });

  it('treats non-array media properties as empty', () => {
    expect(pickStage({
      files: { type: 'text/html' },
      video: 'trailer.mp4',
      audio: { name: 'theme.mp3' },
      images: { name: 'cover.png' },
    })).toEqual({
      kind: null,
      item: null,
      poster: null,
      thumbnails: [],
    });
  });

  it('does not change the input', () => {
    const tis = {
      html: '',
      files: [{ type: 'text/html', name: 'page.html' }],
      video: [{ name: 'trailer.mp4' }],
      audio: [{ name: 'theme.mp3' }],
      images: [
        { name: 'token-icon.png' },
        { name: 'cover.png' },
        { name: 'locked.png', locked: true },
      ],
    };
    const before = structuredClone(tis);

    pickStage(tis);

    expect(tis).toEqual(before);
  });
});
