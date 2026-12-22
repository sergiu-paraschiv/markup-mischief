import { GlobalContext, Vector } from '@engine/core';
import { AssetsInfo, AssetsLoader, CharsInfo } from '@engine/loaders';
import ASSETS from '@src/assets.json';

const absolute = <T extends { path: string }>(info: Record<string, T>) =>
  Object.fromEntries(
    Object.entries(info).map(([name, asset]) => [
      name,
      { ...asset, path: asset.path.replace(/^\./, '') },
    ])
  ) as Record<string, T>;

export const DYNAMIC = absolute(ASSETS.dynamic) as AssetsInfo;
export const CHARS = absolute(ASSETS.chars as unknown as CharsInfo);
export const LOADING = ASSETS.loading.replace(/^\./, '');

let loading: Promise<AssetsLoader> | undefined;

/** Loads the real game assets, once per test file, like the app does. */
export function loadGameAssets(): Promise<AssetsLoader> {
  loading ??= (async () => {
    const loader = new AssetsLoader();
    await loader.init(DYNAMIC, CHARS);
    return loader;
  })();
  return loading.then(loader => {
    GlobalContext.set('assets', loader.assets);
    GlobalContext.set('chars', loader.chars);
    GlobalContext.set('viewport', new Vector(768, 512));
    GlobalContext.set('deviceInfo', undefined);
    return loader;
  });
}
