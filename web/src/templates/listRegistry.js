// Copyright © 2025-2026 Dankest, LLC
// SPDX-License-Identifier: AGPL-3.0-or-later

const modules = import.meta.glob('./lists/*.js', { eager: true });

export function listConfigs(loadedModules = modules) {
    return Object.values(loadedModules).flatMap((module) => (
        Array.isArray(module.configs) ? module.configs : []
    ));
}

export const LIST_CONFIGS = Object.freeze(listConfigs());

export function listConfig(path, configs = LIST_CONFIGS) {
    return configs.find((config) => config.path === path) ?? null;
}
