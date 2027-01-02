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
 * XChain Explorer - the copy of the icon folder to other web servers
 *
 ********************************************************************/

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync, spawn } = require('child_process');
const { expect } = require('chai');
const { IconStore } = require('../../../src/icons/store.js');
const { markOf, readIndex, pictureFile } = require('../../../src/icons/names.js');
const { tempFolder, filesBelow } = require('./support/world.js');

const SCRIPT = path.join(__dirname, '../../../deploy/sync-icons/sync-icons.sh');
const hasRsync = spawnSync('rsync', ['--version']).status === 0;

// An ssh that runs the command on this machine; the host "down" is not there.
const LOCAL_SSH = [
    '#!/bin/bash',
    'while [[ "$1" == -* ]]; do case "$1" in -i|-o|-l) shift 2 ;; *) shift ;; esac; done',
    'if [[ "$1" == *down ]]; then echo "ssh: connection refused" >&2; exit 255; fi',
    'shift',
    'exec /bin/bash -c "$*"',
    ''
].join('\n');

async function setup(){
    const root = tempFolder();
    fs.mkdirSync(path.join(root, 'bin'));
    fs.writeFileSync(path.join(root, 'bin/ssh'), LOCAL_SSH, { mode: 0o755 });
    for(const name of ['web/icons', 'web/release', 'source']) fs.mkdirSync(path.join(root, name), { recursive: true });
    fs.writeFileSync(path.join(root, 'web/release/index.html'), 'stays');
    const env = { PATH: path.join(root, 'bin') + ':' + process.env.PATH, ICONS_SRC: path.join(root, 'source'), ICONS_DEST: path.join(root, 'web/icons'),
        ICONS_TARGETS: 'one', ICONS_SSH_KEY: '/dev/null', ICONS_LOCKFILE: path.join(root, 'lock'), ICONS_LOGFILE: path.join(root, 'log') };
    const store = new IconStore(env.ICONS_SRC);
    const tokens = new Map();
    const icon = async (tick, words) => {
        const large = Buffer.from(words);
        tokens.set(tick, { mark: markOf(large) });
        await store.putIcon('BTC/mainnet', tick, markOf(large), { large, small: Buffer.from('small ' + words) });
    };
    return { root, env, store, tokens, icon, save: () => store.save('BTC/mainnet', tokens), log: () => fs.readFileSync(env.ICONS_LOGFILE, 'utf8'),
        run: (more = {}) => spawnSync('/bin/bash', [SCRIPT], { env: { ...env, ...more }, encoding: 'utf8' }),
        copied: () => filesBelow(env.ICONS_DEST), made: () => filesBelow(env.ICONS_SRC).filter(name => !name.startsWith('.state')) };
}

describe('sync-icons.sh', function(){
    this.timeout(30000);
    before(function(){ if(!hasRsync) this.skip(); });

    it('copies, sends only what changed, and deletes only inside the icon folder', async () => {
        const at = await setup();
        await at.store.open();
        await at.icon('A', 'one'); await at.icon('B', 'two');
        await at.save();
        expect(at.run()).to.include({ status: 0, stderr: '', stdout: '' });
        expect(at.copied()).to.deep.equal(at.made());
        expect(at.copied()).to.have.length(5);
        expect(at.log()).to.match(/one=5 \(worst rc=0\)/);
        at.run();
        expect(at.log()).to.match(/one=0 \(worst rc=0\)\n$/);

        await at.icon('A', 'changed');
        at.tokens.delete('B');
        await at.save();
        await at.store.sweep('BTC/mainnet', at.tokens);
        fs.writeFileSync(path.join(at.env.ICONS_DEST, 'stray'), 'goes');
        expect(at.run().status).to.equal(0);
        expect(at.copied()).to.deep.equal(at.made());
        const index = readIndex(fs.readFileSync(path.join(at.env.ICONS_DEST, 'BTC/mainnet/index.json'), 'utf8'));
        expect(fs.readFileSync(path.join(at.env.ICONS_DEST, pictureFile('BTC/mainnet', 'A', index.get('A'))), 'utf8')).to.equal('changed');
        expect(fs.readFileSync(path.join(at.root, 'web/release/index.html'), 'utf8')).to.equal('stays');
        expect(fs.statSync(path.join(at.env.ICONS_DEST, 'BTC/mainnet/index.json')).mode & 0o777).to.equal(0o644);
    });

    it('fails loudly on an empty or missing source and deletes nothing', async () => {
        const at = await setup();
        await at.store.open();
        fs.writeFileSync(path.join(at.env.ICONS_DEST, 'kept'), 'kept');
        for(const more of [{}, { ICONS_SRC: path.join(at.root, 'nowhere') }]){
            const { status, stderr } = at.run(more);
            expect(status).to.equal(1);
            expect(stderr).to.match(/^sync-icons: source .* (?:holds no icons|is missing)/);
        }
        expect(at.copied()).to.deep.equal(['kept']);
        expect(at.log()).to.match(/FATAL/);
    });

    it('refuses a target folder that is not one of its own', async () => {
        const at = await setup();
        for(const ICONS_DEST of ['/', '/srv', 'icons', '/srv/icons/..', '/srv/../etc/']) expect(at.run({ ICONS_DEST }).status, ICONS_DEST).to.equal(1);
        expect(at.run({ ICONS_DEST: '' }).status).to.not.equal(0);
    });
});

describe('sync-icons.sh with more than one server or run', function(){
    this.timeout(30000);
    before(function(){ if(!hasRsync) this.skip(); });

    it('goes on with the other servers when one is down, and says so', async () => {
        const at = await setup();
        await at.store.open();
        await at.icon('A', 'one');
        await at.save();
        const { status, stderr } = at.run({ ICONS_TARGETS: 'down two' });
        expect(status).to.not.equal(0);
        expect(stderr).to.match(/^sync-icons: down failed/);
        expect(at.copied()).to.have.length(3);
        expect(at.log()).to.match(/down: FAILED/).and.match(/two=3/);
    });

    it('runs once at a time, and a lock of a dead process does not stop it', async () => {
        const at = await setup();
        await at.store.open();
        await at.icon('A', 'one');
        await at.save();
        const other = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)']);
        const ended = new Promise(resolve => other.once('exit', resolve));
        fs.writeFileSync(at.env.ICONS_LOCKFILE, String(other.pid));
        expect(at.run().status).to.equal(0);
        expect(at.copied()).to.deep.equal([]);
        expect(at.log()).to.match(/already running/);
        other.kill();
        await ended;
        expect(at.run().status).to.equal(0);
        expect(at.copied()).to.have.length(3);
        expect(fs.readFileSync(at.env.ICONS_LOCKFILE, 'utf8')).to.equal('');
    });
});
