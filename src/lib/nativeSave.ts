import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { t } from './i18n-core';

/**
 * Saving a result in the Android app, where a download link does nothing: the file goes to the
 * phone's Documents/unktilz folder (other apps and the Files app see it there), and a bubble offers
 * to share it. See SavedToast for the bubble.
 */

export const FOLDER = 'unktilz';

export type SaveNotice = { id: number; name: string; uri: string } | { id: number; error: string };
const listeners = new Set<(n: SaveNotice) => void>();
export const onSaveNotice = (l: (n: SaveNotice) => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
const notify = (n: Omit<SaveNotice, 'id'>) => listeners.forEach((l) => l({ id: Date.now(), ...n } as SaveNotice));

/** A piece of the file as base64 (the plugin takes text). FileReader does it natively, fast. */
const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(',') + 1));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

// A multiple of 3 bytes, so every piece is whole base64 on its own (no "=" in the middle of the file).
const CHUNK = 3 * 1024 * 1024;

/** 'song.mp3' → 'song (2).mp3', like zipOutputs does for names that are taken. */
const numbered = (name: string, i: number) => (i < 2 ? name : name.replace(/(\.[^.]*)?$/, ` (${i})$1`));

async function exists(path: string) {
  try {
    await Filesystem.stat({ path, directory: Directory.Documents });
    return true;
  } catch {
    return false;
  }
}

/** Android 10 and older ask for the storage permission once; newer ones don't need it for own files. */
async function allowed() {
  try {
    const p = await Filesystem.checkPermissions();
    if (p.publicStorage === 'granted') return true;
    return (await Filesystem.requestPermissions()).publicStorage === 'granted';
  } catch {
    return true;
  }
}

async function write(path: string, blob: Blob) {
  // Big results (videos) go in pieces, so the whole file is never one huge string in memory.
  await Filesystem.writeFile({ path, data: await base64(blob.slice(0, CHUNK)), directory: Directory.Documents, recursive: true });
  for (let at = CHUNK; at < blob.size; at += CHUNK) {
    await Filesystem.appendFile({ path, data: await base64(blob.slice(at, at + CHUNK)), directory: Directory.Documents });
  }
  return (await Filesystem.getUri({ path, directory: Directory.Documents })).uri;
}

/** Saves the file and shows the bubble. Never throws: a failure is shown in the bubble too. */
export async function saveNative(blob: Blob, name: string) {
  try {
    if (!(await allowed())) throw new Error(t('The app isn’t allowed to save files. Allow it in the phone’s settings.'));
    let i = 1;
    while (await exists(`${FOLDER}/${numbered(name, i)}`)) i++;
    const file = numbered(name, i);
    const uri = await write(`${FOLDER}/${file}`, blob);
    notify({ name: file, uri });
  } catch (e) {
    notify({ error: e instanceof Error ? e.message : String(e) });
  }
}

export async function shareFile(uri: string) {
  try {
    await Share.share({ files: [uri] });
  } catch {
    /* closed the share sheet */
  }
}
