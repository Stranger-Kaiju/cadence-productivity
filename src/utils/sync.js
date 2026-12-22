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
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#sync=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

export { STORAGE_KEYS };
