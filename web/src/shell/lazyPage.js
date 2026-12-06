// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import { lazy } from 'react';

function resolvedPage(module, name) {
    return { default: module[name] };
}

function synchronousResult(module, name) {
    return {
        then(onFulfilled) {
            return onFulfilled(resolvedPage(module, name));
        },
    };
}

export function lazyNamed(load, name) {
    let loadedModule;
    let request;
    const preload = () => {
        if (loadedModule) return Promise.resolve(loadedModule);
        request ??= load().then(
            (module) => {
                loadedModule = module;
                return module;
            },
            (error) => {
                request = null;
                throw error;
            },
        );
        return request;
    };
    const Page = lazy(() => (
        loadedModule
            ? synchronousResult(loadedModule, name)
            : preload().then((module) => resolvedPage(module, name))
    ));
    Page.preload = preload;
    return Page;
}
