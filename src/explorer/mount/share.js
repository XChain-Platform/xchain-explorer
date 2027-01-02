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
 * XChain Explorer - the routes of the link previews
 *
 * GET /share/{COIN}/{kind}/{id}: the built page with the tags of that page. Apache
 * sends the known preview robots here and nobody else.
 * GET /icon/card/{COIN}/{kind}-{number}-{hash}.jpg: the picture those tags name.
 * Neither route ever answers with an error: what cannot be had is the general preview.
 *
 ********************************************************************/

'use strict';

const { getLogger } = require('../../observability');
const { shareSettings } = require('../../share/settings.js');
const { SharePreviews } = require('../../share/service.js');
const { SITE_IMAGE } = require('../../share/page.js');

const log = getLogger();

// How many preview pages one client may ask for in a minute.
function sharePolicyFor(env){
    return {
        limit:    parseInt(env.EXPLORER_SHARE_RATE_LIMIT_RPM, 10) || 600,
        envVar:   'EXPLORER_SHARE_RATE_LIMIT_RPM',
        windowMs: 60 * 1000
    };
}

const LONG  = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=300';
const MOVED = 'public, max-age=60';

// The entry file's own axios and dns, for the reasons explorer/install.js gives.
let bindings = null;

function useHostBindings(host){
    bindings = host;
}

const isRead = (req) => req.method === 'GET' || req.method === 'HEAD';

async function sendPage(previews, tags, res){
    const html = await previews.html.render(tags);
    // Apache gives people another answer at the same address.
    res.vary('User-Agent');
    res.set('Cache-Control', 'no-cache').type('html').send(html);
}

async function sendCard(previews, req, res){
    const answer = await previews.card(req.path, req.ip);
    // Other sites show this picture.
    res.set('Cross-Origin-Resource-Policy', 'cross-origin');
    if(answer && answer.bytes)
        return res.set('Cache-Control', answer.short ? SHORT : LONG).type('image/jpeg').send(answer.bytes);
    res.set('Cache-Control', MOVED).redirect(302, answer ? previews.settings.origin + answer.moved : SITE_IMAGE);
}

class SharePreviewRoutes {

    // Mounted ahead of /icon, whose handler would otherwise answer for /icon/card.
    mountShareRoutes(host){
        const { configEnv, rateLimit, limitedHandler } = host;
        const settings = shareSettings(configEnv());
        const previews = this.sharePreviews = new SharePreviews(this, settings, { axios: bindings.axios, dns: bindings.dns, log });
        const sharePolicy = sharePolicyFor(configEnv());
        // A bucket of its own: a robot looks at many links in a minute. Past it the
        // answer is the general preview, which costs nothing.
        const limiter = rateLimit({
            windowMs:        sharePolicy.windowMs,
            limit:           sharePolicy.limit,
            standardHeaders: false,
            legacyHeaders:   false,
            handler:         limitedHandler({ service: 'Explorer', name: 'share', ...sharePolicy,
                answer: (res) => { sendPage(previews, null, res).catch(() => res.destroy()); } }),
            skip:            (req) => !isRead(req)
        });
        this.app.use('/share', limiter, (req, res, next) => {
            if(!isRead(req)) return next();
            previews.page(req.path).then(tags => sendPage(previews, tags, res)).catch(next);
        });
        this.app.use('/icon/card', (req, res, next) => {
            if(!isRead(req)) return next();
            sendCard(previews, req, res).catch(next);
        });
    }
}

module.exports = { methods: SharePreviewRoutes.prototype, useHostBindings };
