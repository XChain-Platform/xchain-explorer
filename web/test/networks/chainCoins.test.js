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
 *********************************************************************/

import { describe, expect, it } from "vitest";

import {
  CHAINS,
  CHAIN_LABELS,
  NETWORK_COINS,
  coinsOfChain,
} from "../../src/api/networks.js";

describe("chain coin selection", () => {
  it("selects a chain's coin in network order", () => {
    expect(coinsOfChain("testnet", "DOGE")).toEqual(["TDOGE"]);
    expect(coinsOfChain("mainnet", "LTC")).toEqual(["LTC"]);
  });

  it.each([
    ["regtest", "all"],
    ["testnet", "XRP"],
    ["testnet", undefined],
  ])("returns every %s coin for chain %s", (network, chain) => {
    expect(coinsOfChain(network, chain)).toEqual(NETWORK_COINS[network]);
  });

  it("returns no coins for an unknown network", () => {
    expect(coinsOfChain("devnet", "BTC")).toEqual([]);
  });

  it("freezes every answer", () => {
    const answers = [
      coinsOfChain("testnet", "DOGE"),
      coinsOfChain("mainnet", "LTC"),
      coinsOfChain("regtest", "all"),
      coinsOfChain("testnet", "XRP"),
      coinsOfChain("testnet"),
      coinsOfChain("devnet", "BTC"),
    ];

    expect(answers.every(Object.isFrozen)).toBe(true);
  });

  it("exports a display label for every chain", () => {
    expect(Object.isFrozen(CHAINS)).toBe(true);
    expect(Object.isFrozen(CHAIN_LABELS)).toBe(true);
    expect(CHAIN_LABELS.DOGE).toBe("Dogecoin");
    expect(CHAINS.every((chain) => typeof CHAIN_LABELS[chain] === "string")).toBe(true);
  });
});
