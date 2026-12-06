import { getOutputs } from './blobs';
import type { Job } from './store';
import { fmtNum, t } from '../lib/i18n-core';
import { isNative } from '../lib/platform';

/** Saves a result: a download in the browser, a file in Documents/unktilz in the Android app. */
export function saveBlob(blob: Blob, name: string) {
  if (isNative) {
    // Loaded on first save only, so the browser build never carries the plugins' code up front.
    void import('../lib/nativeSave').then((m) => m.saveNative(blob, name));
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function zipOutputs(outputs: { name: string; blob: Blob }[]): Promise<Blob> {
  // Zipping is rare (jobs with several results), so the zip library loads only then.
  const { zip } = await import('fflate');
  return Promise.all(outputs.map(async (o) => [o.name, new Uint8Array(await o.blob.arrayBuffer())] as const)).then(
    (entries) =>
      new Promise((resolve, reject) => {
        const files: Record<string, Uint8Array> = {};
        for (const [name, data] of entries) {
          let n = name;
          for (let i = 2; files[n]; i++) n = name.replace(/(\.[^.]*)?$/, ` (${i})$1`);
          files[n] = data;
        }
        zip(files, { level: 0 }, (err, data) => (err ? reject(err) : resolve(new Blob([data as BlobPart], { type: 'application/zip' }))));
      }),
  );
}

export async function downloadJob(job: Job) {
  const outputs = await getOutputs(job.id);
  if (!outputs?.length) throw new Error(t('The result is no longer stored. Run the job again.'));
  if (outputs.length === 1) return saveBlob(outputs[0].blob, outputs[0].name);
  // In the app every file is saved by itself: the phone's gallery and apps don't open zips.
  if (isNative) return void import('../lib/nativeSave').then((m) => m.saveNativeMany(outputs));
  const base = job.file.replace(/\.[^.]+$/, '') || job.slug;
  saveBlob(await zipOutputs(outputs), `${base}.zip`);
}

/** Android app: hands the job's results to another app through the phone's share sheet. */
export async function shareJob(job: Job) {
  const outputs = await getOutputs(job.id);
  if (!outputs?.length) throw new Error(t('The result is no longer stored. Run the job again.'));
  const { shareBlobs } = await import('../lib/nativeSave');
  await shareBlobs(outputs);
}

const oneDecimal = (n: number) => fmtNum(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const formatBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${oneDecimal(n / 1024)} KB` : `${oneDecimal(n / 1024 ** 2)} MB`);

/** 'song.ogg' → 'song.mp3' */
export const swapExt = (name: string, ext: string) => `${name.replace(/\.[^./]+$/, '') || 'file'}.${ext}`;
