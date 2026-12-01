import { CapacitorHttp } from '@capacitor/core';

/**
 * The Android app has no local server (start.bat) to pass requests on to sites that send no CORS
 * headers (catbox, Mojang's asset server; see the proxies in vite.config.ts). There the phone itself
 * asks them, through Capacitor's native HTTP, which CORS doesn't apply to.
 */

/** base64 → bytes */
const bytesOf = (b64: string) => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

const base64Of = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(',') + 1));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** A file's bytes, with its status. */
export async function nativeGetBytes(url: string): Promise<{ status: number; bytes: Uint8Array }> {
  const res = await CapacitorHttp.get({ url, responseType: 'arraybuffer' });
  // Binary answers come back as base64 text.
  return { status: res.status, bytes: typeof res.data === 'string' ? bytesOf(res.data) : new Uint8Array() };
}

/** Posts a form (text fields and one file); resolves with the status and the answer as text. */
export async function nativePostForm(
  url: string,
  fields: Record<string, string>,
  file: { key: string; blob: Blob; name: string },
): Promise<{ status: number; text: string }> {
  const data = [
    ...Object.entries(fields).map(([key, value]) => ({ key, value, type: 'string' })),
    { key: file.key, value: await base64Of(file.blob), type: 'base64File', contentType: file.blob.type || 'application/octet-stream', fileName: file.name },
  ];
  const res = await CapacitorHttp.request({
    url,
    method: 'POST',
    data,
    dataType: 'formData',
    // No boundary given: the native side makes one and completes this header.
    headers: { 'Content-Type': 'multipart/form-data' },
    responseType: 'text',
  });
  return { status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
}
