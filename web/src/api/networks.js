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

export const NETWORKS = Object.freeze(["mainnet", "testnet", "regtest"]);

export const NETWORK_COINS = Object.freeze({
  mainnet: Object.freeze(["BTC", "DOGE", "LTC"]),
  testnet: Object.freeze(["TBTC", "TDOGE", "TLTC"]),
  regtest: Object.freeze(["RBTC", "RDOGE", "RLTC"]),
});

export const NETWORK_LABELS = Object.freeze({
  mainnet: "Mainnet",
  testnet: "Testnet",
  regtest: "Regtest",
});

export const CHAINS = Object.freeze(["BTC", "DOGE", "LTC"]);

export const CHAIN_LABELS = Object.freeze({
  BTC: "Bitcoin",
  DOGE: "Dogecoin",
  LTC: "Litecoin",
});

export const COINS = Object.freeze(NETWORKS.flatMap((network) => NETWORK_COINS[network]));

const COIN_NETWORKS = Object.freeze(
  Object.fromEntries(
    NETWORKS.flatMap((network) => NETWORK_COINS[network].map((coin) => [coin, network])),
  ),
);

const BASE_COINS = Object.freeze({
  BTC: "BTC",
  DOGE: "DOGE",
  LTC: "LTC",
  TBTC: "BTC",
  TDOGE: "DOGE",
  TLTC: "LTC",
  RBTC: "BTC",
  RDOGE: "DOGE",
  RLTC: "LTC",
});

export function isCoin(code) {
  return Object.hasOwn(COIN_NETWORKS, code);
}

export function networkOf(coin) {
  return Object.hasOwn(COIN_NETWORKS, coin) ? COIN_NETWORKS[coin] : null;
}

export function btcCoin(network) {
  return NETWORK_COINS[network]?.[0] ?? null;
}

export function baseOf(coin) {
  return Object.hasOwn(BASE_COINS, coin) ? BASE_COINS[coin] : null;
}

export function coinsOfChain(network, chain) {
  const coins = NETWORK_COINS[network];
  if (!coins) return Object.freeze([]);
  if (!CHAINS.includes(chain)) return coins;
  return Object.freeze(coins.filter((coin) => baseOf(coin) === chain));
}

/** The coin that names a chain on the network of another coin, or null for a chain it does not have. */
export function coinOnChain(coin, chain) {
  return NETWORK_COINS[networkOf(coin)]?.find((candidate) => baseOf(candidate) === chain) ?? null;
}
