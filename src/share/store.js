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
 * XChain Explorer - a limited folder of files, the oldest out first
 *
 ********************************************************************/

'use strict';

const fsp = require('fs').promises;
const path = require('path');

// What is known of every file stays in memory, however small the files are.
const MAX_FILES = 50000;

class FileStore {
    constructor({ dir, limit, names }, { fs = fsp, log = null } = {}){
        Object.assign(this, { dir, limit, names, fs, log });
        // Oldest first: a file that is asked for moves to the end.
        this.files = new Map();
        this.total = 0;
        this.writes = 0;
        this.opening = null;
    }

    open(){
        if(!this.opening) this.opening = this.readFolder().catch((error) => {
            if(this.log) this.log.warn('SHARE_FOLDER_OFF', { err: error && error.message });
            return false;
        });
        return this.opening;
    }

    async readFolder(){
        await this.fs.mkdir(this.dir, { recursive: true, mode: 0o700 });
        const own = await this.fs.lstat(this.dir);
        // The default folder is in a place anyone on the machine may write to.
        if(!own.isDirectory() || (process.getuid && own.uid !== process.getuid())) throw new Error('not a folder of this user');
        const found = [];
        for(const name of await this.fs.readdir(this.dir)){
            // A draft a stopped process left behind counts towards no limit, so it goes.
            if(/\.part$/.test(name)) await this.fs.unlink(path.join(this.dir, name)).catch(() => {});
            if(!this.names.test(name)) continue;
            const stat = await this.fs.lstat(path.join(this.dir, name));
            if(stat.isFile()) found.push({ name, size: stat.size, at: stat.mtimeMs });
        }
        found.sort((a, b) => a.at - b.at);
        for(const { name, size, at } of found) this.note(name, { size, at });
        await this.trim();
        return true;
    }

    note(name, file){
        this.forget(name);
        this.files.set(name, file);
        this.total += file.size;
    }

    forget(name){
        this.total -= this.files.get(name)?.size || 0;
        this.files.delete(name);
    }

    async trim(){
        while((this.total > this.limit || this.files.size > MAX_FILES) && this.files.size){
            const [oldest] = this.files.keys();
            this.forget(oldest);
            await this.fs.unlink(path.join(this.dir, oldest)).catch(() => {});
        }
    }

    /** @returns {Promise<{bytes: Buffer, at: number}|null>} the file and when it was written */
    async find(name){
        if(!this.names.test(name) || !await this.open() || !this.files.has(name)) return null;
        const { at } = this.files.get(name);
        try {
            const bytes = await this.fs.readFile(path.join(this.dir, name));
            this.note(name, { size: bytes.length, at });
            return { bytes, at };
        } catch(_){
            this.forget(name);
            return null;
        }
    }

    async put(name, bytes){
        if(!this.names.test(name) || bytes.length > this.limit || !await this.open()) return;
        const file = path.join(this.dir, name);
        const draft = `${file}.${process.pid}.${++this.writes}.part`;
        try {
            await this.fs.writeFile(draft, bytes, { mode: 0o600, flag: 'wx' });
            await this.fs.rename(draft, file);
            this.note(name, { size: bytes.length, at: Date.now() });
            await this.trim();
        } catch(error){
            await this.fs.unlink(draft).catch(() => {});
            if(this.log) this.log.warn('SHARE_FILE_WRITE_FAILED', { err: error && error.message });
        }
    }
}

module.exports = { FileStore };
