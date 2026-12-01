import { useEffect, useState } from 'react';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { APP_VERSION, compareVersions } from './updates';
import { t } from './i18n-core';

/**
 * The Android app's own updates. It asks GitHub for the latest release (not package.json on main,
 * so it never offers a version whose APK isn't up yet), and when it's newer, downloads its
 * unktilz.apk and opens Android's installer (ApkUpdaterPlugin.java). A new version is published
 * with `npm run android:release`.
 */

const LATEST = 'https://api.github.com/repos/unknown-566/unktilz/releases/latest';
const CACHE = 'unktilz-app-update';
/** The release API allows 60 requests an hour from one address: once in a while is plenty. */
const CHECK_EVERY = 30 * 60 * 1000;

export type AppRelease = { version: string; url: string; size: number; checkedAt: number };

type ApkUpdater = {
  download(o: { url: string; size: number }): Promise<void>;
  install(): Promise<{ needsPermission: boolean }>;
  addListener(event: 'progress', fn: (p: { value: number }) => void): Promise<PluginListenerHandle>;
};
const ApkUpdater = registerPlugin<ApkUpdater>('ApkUpdater');

function cached(): AppRelease | null {
  try {
    return JSON.parse(localStorage.getItem(CACHE) ?? 'null') as AppRelease | null;
  } catch {
    return null;
  }
}

/** The newest release that has an APK. Throws when GitHub can't be reached. */
export async function checkAppUpdate(): Promise<AppRelease | null> {
  const res = await fetch(LATEST, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 404) return null; // no release yet
  if (!res.ok) throw new Error(t('GitHub answered {status}', { status: res.status }));
  const data = (await res.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string; size: number }[] };
  const apk = data.assets?.find((a) => a.name === 'unktilz.apk');
  const version = (data.tag_name ?? '').replace(/^v/, '');
  if (!apk || !/^\d+\.\d+\.\d+$/.test(version)) return null;
  const rel = { version, url: apk.browser_download_url, size: apk.size, checkedAt: Date.now() };
  try {
    localStorage.setItem(CACHE, JSON.stringify(rel));
  } catch {
    /* ignore */
  }
  publish(rel);
  return rel;
}

export const isNewer = (rel: AppRelease | null) => !!rel && compareVersions(rel.version, APP_VERSION) > 0;

let current = cached();
const listeners = new Set<(r: AppRelease | null) => void>();
const publish = (r: AppRelease | null) => {
  current = r;
  listeners.forEach((l) => l(r));
};
let started = false;

function start() {
  if (started) return;
  started = true;
  const check = () => {
    if (document.hidden) return;
    const c = cached();
    if (c && Date.now() - c.checkedAt < CHECK_EVERY) return;
    checkAppUpdate().catch(() => {});
  };
  check();
  window.setInterval(check, CHECK_EVERY);
  document.addEventListener('visibilitychange', check);
}

/** The latest release known (checked when the app opens, then every 30 minutes). */
export function useAppRelease() {
  const [rel, setRel] = useState(current);
  useEffect(() => {
    start();
    listeners.add(setRel);
    return () => void listeners.delete(setRel);
  }, []);
  return rel;
}

/**
 * Downloads the release's APK (onProgress gets 0–1) and opens the installer. Resolves
 * 'permission' when Android first has to allow unktilz to install apps (its setting is opened:
 * after allowing it, tap Update again), 'installing' when the installer is open.
 */
export async function downloadAndInstall(rel: AppRelease, onProgress: (p: number) => void): Promise<'permission' | 'installing'> {
  const sub = await ApkUpdater.addListener('progress', (p) => onProgress(p.value));
  try {
    await ApkUpdater.download({ url: rel.url, size: rel.size });
  } finally {
    void sub.remove();
  }
  return (await ApkUpdater.install()).needsPermission ? 'permission' : 'installing';
}

/** After the permission was given in the settings: the APK is already downloaded. */
export async function installDownloaded(): Promise<'permission' | 'installing'> {
  return (await ApkUpdater.install()).needsPermission ? 'permission' : 'installing';
}
