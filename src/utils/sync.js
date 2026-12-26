import { STORAGE_KEYS, exportAllState, importAllState } from './storage.js';

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function createSyncPayload(state) {
  return {
    app: 'cadence-pwa',
    version: 2,
    exportedAt: new Date().toISOString(),
    data: exportAllState(state),
  };
}

export function encodeSyncCode(state) {
  const json = JSON.stringify(createSyncPayload(state));
  return `CADENCE2:${utf8ToBase64(json)}`;
}

export function decodeSyncInput(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) throw new Error('Sync data is empty.');

  let parsed;
  if (trimmed.startsWith('CADENCE2:')) {
    const json = base64ToUtf8(trimmed.slice('CADENCE2:'.length));
    parsed = JSON.parse(json);
  } else {
    parsed = JSON.parse(trimmed);
  }

  if (!parsed || parsed.app !== 'cadence-pwa' || !parsed.data) {
    throw new Error('Unrecognized Cadence backup format.');
  }

  return parsed.data;
}

export function applyDecodedSyncData(data) {
  return importAllState(data);
}

export function downloadBackupJson(state) {
  const payload = JSON.stringify(createSyncPayload(state), null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `cadence-backup-${stamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildShareSyncUrl(state) {
  const code = encodeSyncCode(state);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encodeURIComponent(code)}`;
}

export function clearSyncHashFromUrl() {
  if (
    typeof window !== 'undefined' &&
    (window.location.hash.startsWith('#sync=') || window.location.hash.startsWith('#syncz='))
  ) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

function bytesToBase64Url(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64u) {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
  const binary = atob(b64 + pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Compresses the workspace snapshot into a compact #syncz=... URL hash suitable for
 * offline Direct QR codes (returns null if the snapshot is too large for a scannable QR).
 */
export async function buildDirectQrSyncUrl(state, maxUrlChars = 1950) {
  if (typeof CompressionStream === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  try {
    const payload = JSON.stringify(createSyncPayload(state));
    const rawBytes = new TextEncoder().encode(payload);
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const gzBuf = await new Response(cs.readable).arrayBuffer();
    const encoded = bytesToBase64Url(new Uint8Array(gzBuf));
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}#syncz=${encoded}`;
    return url.length <= maxUrlChars ? url : null;
  } catch {
    return null;
  }
}

export async function decodeDirectQrSyncHash(hashStr) {
  if (!hashStr || !hashStr.startsWith('#syncz=')) {
    throw new Error('Invalid direct QR sync link.');
  }
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Your browser does not support gzip QR decompression.');
  }
  const b64u = decodeURIComponent(hashStr.slice('#syncz='.length));
  const gzBytes = base64UrlToBytes(b64u);
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(gzBytes);
  writer.close();
  const outBuf = await new Response(ds.readable).arrayBuffer();
  const json = new TextDecoder().decode(outBuf);
  const parsed = JSON.parse(json);
  if (!parsed || parsed.app !== 'cadence-pwa' || !parsed.data) {
    throw new Error('Unrecognized Cadence QR backup format.');
  }
  return parsed.data;
}

export { STORAGE_KEYS };
