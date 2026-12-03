// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const modules = import.meta.glob('./details/*.js', { eager: true });

export function detailConfigs(loadedModules = modules) {
    return Object.values(loadedModules).flatMap((module) => (
        Array.isArray(module.configs) ? module.configs : []
    ));
}

export const DETAIL_CONFIGS = Object.freeze(detailConfigs());

export function detailConfig(type, configs = DETAIL_CONFIGS) {
    return configs.find((config) => config.type === type) ?? null;
}
