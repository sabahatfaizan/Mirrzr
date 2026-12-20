import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';

const RELEASE = 'https://api.github.com/repos/sabahatfaizan/Mirrzr/releases/tags/latest-apk';
export type Update = { build: number; url: string; mb: number };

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
  return { build, url: asset.browser_download_url, mb: Math.round(asset.size / 1e5) / 10 };
}

/** Downloads the new APK and hands it to Android's installer. Android asks once to allow installs from this app. */
export async function installUpdate(u: Update) {
  const dest = new File(Paths.cache, 'mcq-grader-update.apk');
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(u.url, dest);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: await getContentUriAsync(file.uri),
    flags: 1,
    type: 'application/vnd.android.package-archive',
  });
}
