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
 * XChain Explorer - tests for the routes, the robots and the Apache lines
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { expect } = require('chai');
const { apacheLines } = require('../../../src/share/apache_lines.js');
const { ROBOT_PATTERN, ROBOTS } = require('../../../src/share/robots.js');
const { isShareRequest } = require('../../../src/share/paths.js');

const ROBOT_NAMES = {
    X: 'Twitterbot/1.0',
    Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    iMessage: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
    Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    Telegram: 'TelegramBot (like TwitterBot)',
    WhatsApp: 'WhatsApp/2.22.20.72 A',
    Signal: 'WhatsApp/2',
    Slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
    LinkedIn: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
    Reddit: 'Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)',
    Mastodon: 'Mastodon/4.3.0 (http.rb/5.2.0; +https://social.example/)',
    Pinterest: 'Mozilla/5.0 (compatible; Pinterestbot/1.0; +https://www.pinterest.com/bot.html)',
    Google: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    Bing: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'
};
const PEOPLE = [
    '', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Twitter for iPhone/10.50',
    'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/21F90 [FBAN/FBIOS;FBAV/470.0]', 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [Pinterest/iOS]',
    'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36 [Pinterest/Android]', 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 [LinkedInApp]/9.29',
    'Mozilla/5.0 (Linux; Android 14) Chrome/120 Safari/537.36 Telegram-Android/10.14', 'Mozilla/5.0 (Macintosh) WhatsAppElectron/2.2 Chrome/120',
    'Mozilla/5.0 (Macintosh) discord/1.0.9 Chrome/120 Electron/28', 'Mozilla/5.0 (Macintosh) Slack_SSB/4.38', 'Mozilla/5.0 (iPhone) Reddit/Version 2024.1',
    'Mozilla/5.0 (iPhone) GSA/300.0 Mobile/15E148', 'Mozilla/5.0 (iPhone) BingSapphire/30'
];

describe('share: robots and Apache lines', () => {
    it('knows every robot and takes no person for one', () => {
        const pattern = new RegExp(ROBOT_PATTERN, 'i');
        for(const [name, agent] of Object.entries(ROBOT_NAMES)) expect(pattern.test(agent), name).to.equal(true);
        for(const agent of PEOPLE) expect(pattern.test(agent), agent).to.equal(false);
        for(const { name, pattern: own } of ROBOTS) expect(Object.values(ROBOT_NAMES).some(agent => new RegExp(own, 'i').test(agent)), name).to.equal(true);
    });

    it('keeps the Apache lines in the deploy folder as generated', () => {
        const kept = fs.readFileSync(path.join(__dirname, '../../../deploy/apache/explorer-share-robots.conf'), 'utf8');
        expect(kept).to.equal(apacheLines());
        expect(kept.split('\n').filter(line => /RewriteCond %\{HTTP_USER_AGENT\}/.test(line))).to.have.length(1);
    });

    it('moves only the preview pages out of the common limit', () => {
        const ask = (method, where) => isShareRequest({ method, path: where });
        expect(ask('GET', '/share/BTC/token/A')).to.equal(true);
        expect(ask('POST', '/share/BTC/token/A')).to.equal(false);
        for(const where of ['/shares', '/BTC/share/x', '/BTC/api/token/share', '/']) expect(ask('GET', where), where).to.equal(false);
    });
});
