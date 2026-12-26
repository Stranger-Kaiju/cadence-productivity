/**
 * End-to-end encrypted 2-device pairing & sync using a 6-digit OTP and/or QR code.
 *
 * Why an E2EE HTTPS/WSS relay instead of WebRTC P2P?
 * - WebRTC frequently times out across Wi-Fi <-> 4G/5G mobile data, college Wi-Fi,
 *   or symmetric NATs without paid TURN servers.
 * - HTTPS/WSS on port 443 works reliably across virtually all networks.
 * - All synced data is encrypted in the browser using an ephemeral ECDH P-256 key
 *   exchange + AES-256-GCM before leaving the device, so the relay never sees plaintext.
 * - Strict 2-device limit: each session locks to the Host + first Receiver (device 3 is rejected).
 */

import { createSyncPayload } from './sync.js';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_PAIRED_DEVICES = 2;

const RELAY_BASE_HTTP = 'https://ntfy.sh';
const RELAY_BASE_WS = 'wss://ntfy.sh';
const CHUNK_SIZE = 2800; // Stays comfortably below ntfy's 4096-byte inline message limit
const LOOKUP_TIMEOUT_MS = 25000; // Only while searching for host_ready (never kills approved wait)

export function generateOtpCode() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(buf[0] % 1000000).padStart(6, '0');
  }
  return String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
}

export function generateRandomHex(bytesLen = 6) {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(bytesLen);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(16).slice(2, 2 + bytesLen * 2).padEnd(bytesLen * 2, '0');
}

export function generatePairToken() {
  return generateRandomHex(4);
}

export function normalizeOtp(input = '') {
  return String(input).replace(/\D/g, '').slice(0, 6);
}

export function formatOtpDisplay(otp = '') {
  const digits = normalizeOtp(otp);
  if (digits.length !== 6) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function buildPairUrl(otp, token) {
  const cleanOtp = normalizeOtp(otp);
  if (typeof window === 'undefined') {
    return `#pair=${cleanOtp}${token ? `&k=${encodeURIComponent(token)}` : ''}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#pair=${cleanOtp}${token ? `&k=${encodeURIComponent(token)}` : ''}`;
}

export function parsePairHash(hashStr = '') {
  if (!hashStr || !hashStr.startsWith('#pair=')) return null;
  const raw = hashStr.slice('#pair='.length);
  const [otpPart, ...rest] = raw.split('&');
  const otp = normalizeOtp(decodeURIComponent(otpPart || ''));
  if (otp.length !== 6) return null;

  let token = '';
  for (const part of rest) {
    if (part.startsWith('k=')) {
      token = decodeURIComponent(part.slice(2));
    }
  }
  return { otp, token };
}

export function clearPairHashFromUrl() {
  if (typeof window !== 'undefined' && window.location.hash.startsWith('#pair=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

export function summarizeSyncData(data) {
  return {
    habits: Array.isArray(data?.habits) ? data.habits.length : 0,
    tasks: Array.isArray(data?.tasks) ? data.tasks.length : 0,
    events: Array.isArray(data?.events) ? data.events.length : 0,
    courses: Array.isArray(data?.courses) ? data.courses.length : 0,
    assessments: Array.isArray(data?.assessments) ? data.assessments.length : 0,
  };
}

function bytesToBase64(bytes) {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveTopicForOtp(otp) {
  const clean = normalizeOtp(otp);
  const encoded = new TextEncoder().encode(`cadence-e2e-v3:${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `cadence-s-${hex.slice(0, 24)}`;
}

async function generateEcdhKeyPair() {
  return crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey']
  );
}

async function exportPublicKeyB64(publicKey) {
  const raw = await crypto.subtle.exportKey('raw', publicKey);
  return bytesToBase64(new Uint8Array(raw));
}

async function importPublicKeyB64(b64) {
  const raw = base64ToBytes(b64);
  return crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
}

async function deriveSharedAesKey(privateKey, peerPublicKey) {
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function maybeCompressUtf8(jsonStr) {
  const rawBytes = new TextEncoder().encode(jsonStr);
  if (typeof CompressionStream === 'undefined') {
    return { bytes: rawBytes, encoding: 'utf8' };
  }
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const outBuf = await new Response(cs.readable).arrayBuffer();
    const gzBytes = new Uint8Array(outBuf);
    if (gzBytes.length < rawBytes.length) {
      return { bytes: gzBytes, encoding: 'gzip' };
    }
  } catch {
    // Fallback to raw UTF-8
  }
  return { bytes: rawBytes, encoding: 'utf8' };
}

async function maybeDecompressUtf8(bytes, encoding) {
  if (encoding === 'gzip' && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const outBuf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(outBuf);
  }
  return new TextDecoder().decode(bytes);
}

export async function encryptPayloadForTransfer(aesKey, payloadObj) {
  const json = JSON.stringify(payloadObj);
  const { bytes, encoding } = await maybeCompressUtf8(json);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    bytes
  );
  return {
    iv: bytesToBase64(iv),
    encoding,
    cipherB64: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptPayloadFromTransfer(aesKey, { iv, encoding, cipherB64 }) {
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(iv) },
    aesKey,
    base64ToBytes(cipherB64)
  );
  const json = await maybeDecompressUtf8(new Uint8Array(plainBuf), encoding);
  return JSON.parse(json);
}

export function splitIntoChunks(str, size = CHUNK_SIZE) {
  const chunks = [];
  for (let i = 0; i < str.length; i += size) {
    chunks.push(str.slice(i, i + size));
  }
  return chunks.length > 0 ? chunks : [''];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function publishMessage(topic, messageObj, baseHttp = RELAY_BASE_HTTP) {
  const body = JSON.stringify(messageObj);
  const res = await fetch(`${baseHttp}/${topic}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body,
  });
  if (!res.ok) {
    throw new Error(`Relay publish failed (${res.status})`);
  }
}

function openRelaySocket(topic, { since = 'all', baseWs = RELAY_BASE_WS, onMessage, onOpen, onError }) {
  const ws = new WebSocket(`${baseWs}/${topic}/ws?since=${encodeURIComponent(since)}`);
  ws.addEventListener('open', () => onOpen?.());
  ws.addEventListener('error', (err) => onError?.(err));
  ws.addEventListener('message', (event) => {
    try {
      const envelope = JSON.parse(event.data);
      if (envelope?.event !== 'message' || typeof envelope.message !== 'string') return;
      const msg = JSON.parse(envelope.message);
      if (msg && typeof msg === 'object') {
        onMessage?.(msg, envelope);
      }
    } catch {
      // Ignore malformed/unrelated messages
    }
  });
  return ws;
}

/**
 * Starts a Host pairing session (displays OTP + QR code, accepts at most 1 peer = 2 devices total).
 */
export async function startHostPairingSession({
  stateSnapshot,
  onReady,
  onPeerWaitingApproval,
  onSending,
  onComplete,
  onError,
  onExpired,
  relayHttp = RELAY_BASE_HTTP,
  relayWs = RELAY_BASE_WS,
}) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    onError?.('Secure browser encryption (HTTPS) is required for live OTP/QR sync.');
    return { destroy: () => {} };
  }

  const otp = generateOtpCode();
  const token = generatePairToken();
  const sessionId = generateRandomHex(6);
  const topic = await deriveTopicForOtp(otp);
  const pairUrl = buildPairUrl(otp, token);
  const expiresAt = Date.now() + OTP_TTL_MS;
  const hostKeys = await generateEcdhKeyPair();
  const hostPubB64 = await exportPublicKeyB64(hostKeys.publicKey);

  let closed = false;
  let pairedDeviceId = null;
  let transferStarted = false;
  let ws = null;
  let reconnectTimer = null;
  let expiryTimer = null;

  const publishClosed = () => {
    publishMessage(topic, { type: 'closed', sessionId }, relayHttp).catch(() => {});
  };

  const destroy = ({ announceClose = true } = {}) => {
    if (closed) return;
    closed = true;
    if (expiryTimer) clearTimeout(expiryTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (announceClose) publishClosed();
    try {
      ws?.close();
    } catch {
      // Ignore
    }
  };

  expiryTimer = setTimeout(() => {
    if (!closed) {
      onExpired?.();
      destroy({ announceClose: true });
    }
  }, OTP_TTL_MS);

  const sendEncryptedSnapshot = async (receiverDeviceId, receiverPubB64) => {
    if (closed || transferStarted) return;
    transferStarted = true;
    onSending?.();

    try {
      const peerPub = await importPublicKeyB64(receiverPubB64);
      const aesKey = await deriveSharedAesKey(hostKeys.privateKey, peerPub);
      const payload = createSyncPayload(stateSnapshot);
      const { iv, encoding, cipherB64 } = await encryptPayloadForTransfer(aesKey, payload);
      const chunks = splitIntoChunks(cipherB64, CHUNK_SIZE);
      const transferId = generateRandomHex(4);

      for (let i = 0; i < chunks.length; i++) {
        if (closed) return;
        await publishMessage(
          topic,
          {
            type: 'chunk',
            sessionId,
            targetDeviceId: receiverDeviceId,
            transferId,
            idx: i,
            total: chunks.length,
            iv: i === 0 ? iv : undefined,
            encoding: i === 0 ? encoding : undefined,
            data: chunks[i],
          },
          relayHttp
        );
        if (i < chunks.length - 1) await sleep(90);
      }
    } catch {
      transferStarted = false;
      onError?.('Failed to encrypt or send snapshot. Check internet and try again.');
    }
  };

  const connectSocket = (isInitial = false) => {
    if (closed) return;
    ws = openRelaySocket(topic, {
      since: isInitial ? '1m' : 'all',
      baseWs: relayWs,
      onOpen: async () => {
        if (closed) return;
        if (isInitial) {
          try {
            await publishMessage(
              topic,
              {
                type: 'host_ready',
                sessionId,
                pubKey: hostPubB64,
                createdAt: Date.now(),
                expiresAt,
              },
              relayHttp
            );
            if (!closed) {
              onReady?.({
                otp,
                token,
                pairUrl,
                expiresAt,
                connectedDevices: 1,
                maxDevices: MAX_PAIRED_DEVICES,
              });
            }
          } catch {
            if (!closed) {
              onError?.('Could not reach sync relay (check internet or use File Backup).');
              destroy({ announceClose: false });
            }
          }
        }
      },
      onMessage: (msg) => {
        if (closed || msg.sessionId !== sessionId) return;

        if (msg.type === 'join' && msg.deviceId && msg.pubKey) {
          // Strict 2-device cap: reject any 3rd device trying the same OTP
          if (pairedDeviceId && pairedDeviceId !== msg.deviceId) {
            publishMessage(
              topic,
              {
                type: 'full',
                sessionId,
                targetDeviceId: msg.deviceId,
                reason: 'Session full: maximum 2 devices can pair at a time.',
              },
              relayHttp
            ).catch(() => {});
            return;
          }

          if (pairedDeviceId === msg.deviceId) return; // Ignore duplicate join
          pairedDeviceId = msg.deviceId;

          if (msg.token && msg.token === token) {
            // QR scan verified automatically via embedded secret token
            sendEncryptedSnapshot(msg.deviceId, msg.pubKey);
          } else {
            // Manual 6-digit OTP entry: let Host confirm before sending
            publishMessage(
              topic,
              {
                type: 'awaiting_approval',
                sessionId,
                targetDeviceId: msg.deviceId,
              },
              relayHttp
            ).catch(() => {});

            onPeerWaitingApproval?.({
              connectedDevices: 2,
              maxDevices: MAX_PAIRED_DEVICES,
              approveSend: () => sendEncryptedSnapshot(msg.deviceId, msg.pubKey),
              reject: () => {
                publishMessage(
                  topic,
                  {
                    type: 'rejected',
                    sessionId,
                    targetDeviceId: msg.deviceId,
                    reason: 'Transfer declined on the other device.',
                  },
                  relayHttp
                ).catch(() => {});
                pairedDeviceId = null;
                transferStarted = false;
              },
            });
          }
        } else if (msg.type === 'ack' && msg.deviceId === pairedDeviceId) {
          onComplete?.();
          setTimeout(() => destroy({ announceClose: true }), 250);
        }
      },
    });

    ws.addEventListener('close', () => {
      if (!closed) {
        reconnectTimer = setTimeout(() => connectSocket(false), 1500);
      }
    });
  };

  connectSocket(true);

  return { otp, token, pairUrl, expiresAt, destroy: () => destroy({ announceClose: true }) };
}

/**
 * Starts a Receiver pairing session (connects via 6-digit OTP or scanned QR token).
 */
export async function startReceiverPairingSession({
  otp,
  token = '',
  onStatus,
  onPayload,
  onError,
  relayHttp = RELAY_BASE_HTTP,
  relayWs = RELAY_BASE_WS,
}) {
  const cleanOtp = normalizeOtp(otp);
  if (cleanOtp.length !== 6) {
    onError?.('Please enter a valid 6-digit OTP code.');
    return { destroy: () => {} };
  }

  if (typeof crypto === 'undefined' || !crypto.subtle) {
    onError?.('Secure browser encryption (HTTPS) is required for live OTP/QR sync.');
    return { destroy: () => {} };
  }

  const topic = await deriveTopicForOtp(cleanOtp);
  const deviceId = generateRandomHex(6);
  const receiverKeys = await generateEcdhKeyPair();
  const receiverPubB64 = await exportPublicKeyB64(receiverKeys.publicKey);

  let closed = false;
  let ws = null;
  let activeSessionId = null;
  let hostPubKey = null;
  let aesKey = null;
  let joined = false;
  let received = false;
  const closedSessions = new Set();
  const pendingHosts = [];
  const transfers = new Map();
  let lookupTimer = null;
  let joinDebounceTimer = null;
  let reconnectTimer = null;

  const destroy = () => {
    if (closed) return;
    closed = true;
    if (lookupTimer) clearTimeout(lookupTimer);
    if (joinDebounceTimer) clearTimeout(joinDebounceTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    try {
      ws?.close();
    } catch {
      // Ignore
    }
  };

  lookupTimer = setTimeout(() => {
    if (!closed && !joined && !received) {
      onError?.(
        'No active device found for that OTP. Keep "Show OTP / QR" open on the other device and verify the 6 digits.'
      );
      destroy();
    }
  }, LOOKUP_TIMEOUT_MS);

  const attemptJoinBestHost = async () => {
    if (closed || joined || received) return;
    const now = Date.now();
    const validHosts = pendingHosts
      .filter((h) => h.expiresAt > now && !closedSessions.has(h.sessionId))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (validHosts.length === 0) return;

    const chosen = validHosts[0];
    joined = true;
    activeSessionId = chosen.sessionId;
    if (lookupTimer) clearTimeout(lookupTimer);

    try {
      hostPubKey = await importPublicKeyB64(chosen.pubKey);
      aesKey = await deriveSharedAesKey(receiverKeys.privateKey, hostPubKey);

      onStatus?.(
        token
          ? 'Paired (2/2 devices)! Decrypting incoming snapshot…'
          : 'Connected (2/2 devices)! Confirming with the other device…'
      );

      await publishMessage(
        topic,
        {
          type: 'join',
          sessionId: activeSessionId,
          deviceId,
          pubKey: receiverPubB64,
          token: token || null,
        },
        relayHttp
      );
    } catch {
      onError?.('Could not reach sync relay (check internet or use File Backup).');
      destroy();
    }
  };

  const handleChunk = async (msg) => {
    if (!aesKey || msg.targetDeviceId !== deviceId) return;
    const tid = msg.transferId || 'default';
    let entry = transfers.get(tid);
    if (!entry) {
      entry = {
        total: msg.total || 1,
        parts: new Array(msg.total || 1),
        receivedCount: 0,
        iv: null,
        encoding: 'utf8',
      };
      transfers.set(tid, entry);
    }

    if (msg.idx === 0) {
      entry.iv = msg.iv;
      entry.encoding = msg.encoding || 'utf8';
    }
    if (entry.parts[msg.idx] === undefined) {
      entry.parts[msg.idx] = msg.data;
      entry.receivedCount += 1;
    }

    if (entry.total > 1) {
      onStatus?.(`Receiving encrypted data (${entry.receivedCount}/${entry.total})…`);
    }

    if (entry.receivedCount === entry.total && entry.iv) {
      received = true;
      if (lookupTimer) clearTimeout(lookupTimer);
      try {
        const payload = await decryptPayloadFromTransfer(aesKey, {
          iv: entry.iv,
          encoding: entry.encoding,
          cipherB64: entry.parts.join(''),
        });
        onPayload?.(payload, () => {
          publishMessage(
            topic,
            { type: 'ack', sessionId: activeSessionId, deviceId },
            relayHttp
          ).catch(() => {});
          setTimeout(destroy, 250);
        });
      } catch {
        onError?.('Failed to decrypt synced data. Please regenerate a new OTP and retry.');
        destroy();
      }
    }
  };

  const connectSocket = () => {
    if (closed) return;
    ws = openRelaySocket(topic, {
      since: 'all',
      baseWs: relayWs,
      onOpen: () => {
        if (!closed && !joined) {
          onStatus?.('Looking up OTP session…');
        }
      },
      onMessage: (msg) => {
        if (closed) return;

        if (msg.type === 'closed' && msg.sessionId) {
          closedSessions.add(msg.sessionId);
          if (activeSessionId === msg.sessionId && !received) {
            onError?.('That OTP session expired or was closed on the other device.');
            destroy();
          }
          return;
        }

        if (msg.type === 'host_ready' && msg.sessionId && msg.pubKey) {
          if (closedSessions.has(msg.sessionId) || msg.expiresAt <= Date.now()) return;
          if (!pendingHosts.some((h) => h.sessionId === msg.sessionId)) {
            pendingHosts.push(msg);
          }
          // Brief debounce so replay catches both host_ready and any closed marker first
          if (!joined) {
            if (joinDebounceTimer) clearTimeout(joinDebounceTimer);
            joinDebounceTimer = setTimeout(attemptJoinBestHost, 350);
          }
          return;
        }

        if (!activeSessionId || msg.sessionId !== activeSessionId) return;

        if (msg.type === 'awaiting_approval' && msg.targetDeviceId === deviceId) {
          onStatus?.('Connected (2/2 devices)! Tap "Send Data Now" on the other device…');
        } else if (msg.type === 'full' && msg.targetDeviceId === deviceId) {
          onError?.(msg.reason || 'Pairing session is full (maximum 2 devices at a time).');
          destroy();
        } else if (msg.type === 'rejected' && msg.targetDeviceId === deviceId) {
          onError?.(msg.reason || 'Transfer declined on the other device.');
          destroy();
        } else if (msg.type === 'chunk') {
          handleChunk(msg);
        }
      },
    });

    ws.addEventListener('close', () => {
      if (!closed && !received) {
        reconnectTimer = setTimeout(connectSocket, 1500);
      }
    });
  };

  connectSocket();

  return { destroy };
}
