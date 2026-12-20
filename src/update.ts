import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { cacheDirectory, createDownloadResumable, deleteAsync, getContentUriAsync, getInfoAsync, readDirectoryAsync } from 'expo-file-system/legacy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

const RELEASE = 'https://api.github.com/repos/sabahatfaizan/Mirrzr/releases/tags/latest-apk';
export type Update = { build: number; url: string; bytes: number; mb: number };

/** The build number of the installed app (the CI run number it was built from). */
export const currentBuild = () => Number(Application.nativeBuildVersion) || 0;

/** Looks at the rolling "latest-apk" release. Returns the newer build, or null when this phone is up to date. */
export async function checkUpdate(): Promise<Update | null> {
  const res = await fetch(RELEASE, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`Could not check for updates (${res.status}).`);
  const rel = await res.json();
  const build = Number(/Build (\d+)/.exec(String(rel.body ?? ''))?.[1]);
  const asset = (rel.assets ?? []).find((a: { name: string }) => a.name === 'mcq-grader.apk');
  if (!build || !asset || build <= currentBuild()) return null;
  return { build, url: asset.browser_download_url, bytes: asset.size, mb: Math.round(asset.size / 1e5) / 10 };
}

// Downloaded updates live in the cache as mcq-grader-<build>.apk. Only one is ever kept: a new download removes the old
// ones first, and at start-up any that are not newer than the installed app (it was installed, or is outdated) go too.
const FILE = /^mcq-grader-(\d+)\.apk(\.part)?$/;
async function removeUpdates(keep: (build: number) => boolean) {
  try {
    for (const name of await readDirectoryAsync(cacheDirectory!)) {
      const m = FILE.exec(name);
      if (m && !keep(Number(m[1]))) await deleteAsync(cacheDirectory + name, { idempotent: true });
    }
  } catch { /* nothing to clean */ }
}
export const cleanOldUpdates = () => removeUpdates(b => b > currentBuild());

export type Phase = 'idle' | 'downloading' | 'ready' | 'failed';
export type Progress = { phase: Phase; pct: number | null; got: number; message: string };
const IDLE: Progress = { phase: 'idle', pct: 0, got: 0, message: '' };
const STALL_MS = 30_000;

/** Downloads the update with live progress, then opens Android's installer. If the download stalls or fails, the browser takes over. */
export function useUpdateDownload(u: Update) {
  const [state, setState] = useState<Progress>(IDLE);
  const task = useRef<ReturnType<typeof createDownloadResumable> | null>(null);
  const alive = useRef(true);
  const uri = cacheDirectory + `mcq-grader-${u.build}.apk`;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const set = (s: Progress) => { if (alive.current) setState(s); };

  const openInBrowser = async () => { try { await Linking.openURL(u.url); } catch { /* nothing more to try */ } };

  const install = useCallback(async () => {
    try {
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: await getContentUriAsync(uri), flags: 1, type: 'application/vnd.android.package-archive',
      });
    } catch (e) {
      set({ phase: 'failed', pct: null, got: 0, message: `Android could not open the installer. ${(e as Error).message}`.trim() });
    }
  }, [uri]);

  const start = useCallback(async () => {
    await removeUpdates(() => false); // the old files go first, so copies never pile up
    set({ phase: 'downloading', pct: 0, got: 0, message: '' });
    let last = 0, moved = Date.now(), stalled = false;
    const watch = setInterval(() => {
      if (Date.now() - moved > STALL_MS) {
        stalled = true; clearInterval(watch); task.current?.pauseAsync().catch(() => {});
        set({ phase: 'failed', pct: null, got: 0, message: 'The download got stuck. Try again, or open it in your browser.' });
      }
    }, 3000);
    try {
      task.current = createDownloadResumable(u.url, uri, {}, p => {
        if (p.totalBytesWritten !== last) { last = p.totalBytesWritten; moved = Date.now(); }
        const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : u.bytes;
        set({ phase: 'downloading', pct: Math.min(99, Math.round((p.totalBytesWritten / total) * 100)), got: p.totalBytesWritten, message: '' });
      });
      const res = await task.current.downloadAsync();
      clearInterval(watch);
      if (stalled) return;
      if (!res) throw new Error('The download was stopped.');
      const info = await getInfoAsync(uri);
      if (!info.exists || (u.bytes > 0 && info.size !== u.bytes)) throw new Error('The file did not download completely.');
      set({ phase: 'ready', pct: 100, got: u.bytes, message: '' });
      await install();
    } catch (e) {
      clearInterval(watch);
      if (!stalled) set({ phase: 'failed', pct: null, got: 0, message: (e as Error).message });
    }
  }, [u, uri, install]);

  const cancel = useCallback(async () => {
    try { await task.current?.pauseAsync(); } catch { /* already finished */ }
    await removeUpdates(() => false);
    set(IDLE);
  }, []);

  return { state, start, install, cancel, openInBrowser };
}
