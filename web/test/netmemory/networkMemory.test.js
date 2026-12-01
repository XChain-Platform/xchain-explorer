// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import { describe, expect, it } from 'vitest';

import {
  NETWORK_STORAGE_KEY,
  readNetwork,
  writeNetwork,
} from '../../src/shell/networkMemory.js';

const networks = ['mainnet', 'testnet', 'regtest'];

function memoryStorage(initialValue = null) {
  let value = initialValue;

  return {
    getItem(key) {
      return key === NETWORK_STORAGE_KEY ? value : null;
    },
    setItem(key, nextValue) {
      if (key === NETWORK_STORAGE_KEY) {
        value = nextValue;
      }
    },
  };
}

describe('networkMemory', () => {
  it('writes mainnet and reads it back', () => {
    const storage = memoryStorage();

    expect(writeNetwork(storage, 'mainnet', networks)).toBe(true);
    expect(readNetwork(storage, networks)).toBe('mainnet');
  });

  it('reads a stored devnet as null', () => {
    expect(readNetwork(memoryStorage('devnet'), networks)).toBeNull();
  });

  it('reads empty storage as null', () => {
    expect(readNetwork(memoryStorage(), networks)).toBeNull();
  });

  it('handles null storage', () => {
    expect(readNetwork(null, networks)).toBeNull();
    expect(writeNetwork(null, 'mainnet', networks)).toBe(false);
  });

  it('rejects devnet without changing the stored value', () => {
    const storage = memoryStorage('testnet');

    expect(writeNetwork(storage, 'devnet', networks)).toBe(false);
    expect(readNetwork(storage, networks)).toBe('testnet');
  });

  it('reads null when getItem throws', () => {
    const storage = {
      getItem() {
        throw new Error('unavailable');
      },
    };

    expect(readNetwork(storage, networks)).toBeNull();
  });

  it('returns false when setItem throws', () => {
    const storage = {
      setItem() {
        throw new Error('quota exceeded');
      },
    };

    expect(writeNetwork(storage, 'mainnet', networks)).toBe(false);
  });
});
