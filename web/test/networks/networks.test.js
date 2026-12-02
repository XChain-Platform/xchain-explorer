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

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  COINS,
  NETWORK_COINS,
  NETWORK_LABELS,
  NETWORKS,
  baseOf,
  btcCoin,
  isCoin,
  networkOf,
} from "../../src/api/networks.js";

const EXPECTED_COINS = [
  "BTC",
  "DOGE",
  "LTC",
  "TBTC",
  "TDOGE",
  "TLTC",
  "RBTC",
  "RDOGE",
  "RLTC",
];

describe("network tables", () => {
  it("exports the networks, labels, and nine coins in canonical order", () => {
    expect(NETWORKS).toEqual(["mainnet", "testnet", "regtest"]);
    expect(NETWORK_COINS).toEqual({
      mainnet: ["BTC", "DOGE", "LTC"],
      testnet: ["TBTC", "TDOGE", "TLTC"],
      regtest: ["RBTC", "RDOGE", "RLTC"],
    });
    expect(NETWORK_LABELS).toEqual({
      mainnet: "Mainnet",
      testnet: "Testnet",
      regtest: "Regtest",
    });
    expect(COINS).toEqual(EXPECTED_COINS);
  });

  it("freezes every exported table", () => {
    expect(Object.isFrozen(NETWORKS)).toBe(true);
    expect(Object.isFrozen(NETWORK_COINS)).toBe(true);
    expect(Object.values(NETWORK_COINS).every(Object.isFrozen)).toBe(true);
    expect(Object.isFrozen(NETWORK_LABELS)).toBe(true);
    expect(Object.isFrozen(COINS)).toBe(true);
  });

  it("accepts only exact canonical coin codes", () => {
    expect(EXPECTED_COINS.every(isCoin)).toBe(true);
    expect(isCoin("XBTC")).toBe(false);
    expect(isCoin("tbtc")).toBe(false);
  });

  it.each([
    ["BTC", "mainnet"],
    ["DOGE", "mainnet"],
    ["LTC", "mainnet"],
    ["TBTC", "testnet"],
    ["TDOGE", "testnet"],
    ["TLTC", "testnet"],
    ["RBTC", "regtest"],
    ["RDOGE", "regtest"],
    ["RLTC", "regtest"],
  ])("maps %s to %s", (coin, network) => {
    expect(networkOf(coin)).toBe(network);
  });

  it("returns null for unknown and non-canonical coin codes", () => {
    expect(networkOf("XBTC")).toBeNull();
    expect(networkOf("tbtc")).toBeNull();
    expect(networkOf("toString")).toBeNull();
  });

  it.each([
    ["mainnet", "BTC"],
    ["testnet", "TBTC"],
    ["regtest", "RBTC"],
    ["devnet", null],
  ])("selects the BTC chain for %s", (network, coin) => {
    expect(btcCoin(network)).toBe(coin);
  });

  it.each([
    ["BTC", "BTC"],
    ["DOGE", "DOGE"],
    ["LTC", "LTC"],
    ["TBTC", "BTC"],
    ["TDOGE", "DOGE"],
    ["TLTC", "LTC"],
    ["RBTC", "BTC"],
    ["RDOGE", "DOGE"],
    ["RLTC", "LTC"],
  ])("maps %s to base chain %s", (coin, base) => {
    expect(baseOf(coin)).toBe(base);
  });

  it("returns null for an unknown base coin", () => {
    expect(baseOf("XBTC")).toBeNull();
    expect(baseOf("toString")).toBeNull();
  });

  it("contains no endpoint or asset path text", () => {
    const sourcePath = import.meta.url.startsWith("file:")
      ? resolve(dirname(fileURLToPath(import.meta.url)), "../../src/api/networks.js")
      : resolve(process.cwd(), "web/src/api/networks.js");
    const source = readFileSync(sourcePath, "utf8");

    expect(source).not.toContain("/api/");
    expect(source).not.toContain("/icon/");
    expect(source).not.toContain("/relay");
  });
});
