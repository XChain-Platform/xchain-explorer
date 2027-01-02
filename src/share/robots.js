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
 * XChain Explorer - the robots that fetch a page to preview its link
 *
 * The one list. The Apache lines are generated from it (npm run share:apache) and a
 * test compares the two. Each entry names what stands in the robot's User-Agent and
 * in no person's: an app's own browser also carries the app's name, so "Pinterest/"
 * or "LinkedInApp" must never match.
 *
 ********************************************************************/

'use strict';

const ROBOTS = Object.freeze([
    { name: 'X',                     pattern: 'Twitterbot/' },
    // Messages on Apple devices names itself after these two robots as well.
    { name: 'Facebook and iMessage', pattern: 'facebookexternalhit|Facebot' },
    { name: 'Discord',               pattern: 'Discordbot' },
    { name: 'Telegram',              pattern: 'TelegramBot' },
    // Signal calls itself WhatsApp too.
    { name: 'WhatsApp and Signal',   pattern: '^WhatsApp(?:/|$)' },
    { name: 'Slack',                 pattern: 'Slackbot|Slack-ImgProxy' },
    { name: 'LinkedIn',              pattern: 'LinkedInBot' },
    { name: 'Reddit',                pattern: 'redditbot' },
    { name: 'Mastodon',              pattern: 'Mastodon/' },
    { name: 'Pinterest',             pattern: 'pinterest\\.com/bot' },
    { name: 'Google',                pattern: 'Googlebot' },
    { name: 'Bing',                  pattern: 'bingbot|BingPreview/' }
]);

/** The list as one pattern, as Apache and JavaScript both read it. */
const ROBOT_PATTERN = ROBOTS.map(({ pattern }) => pattern).join('|');

module.exports = { ROBOTS, ROBOT_PATTERN };
