/**
 * End-to-end encrypted 2-device pairing & sync using a 6-digit OTP and/or QR code.
 *
 * Uses MQTT v3.1.1 over WSS (EMQX primary + HiveMQ fallback) — works directly from
 * GitHub Pages, Android, iPhone, Wi-Fi, and 4G/5G without CORS or WebRTC NAT failures.
 *
 * Security:
 * - All synced data is encrypted in the browser using ephemeral ECDH P-256 + AES-256-GCM.
 *   The MQTT broker never sees plaintext or the 6-digit OTP.
 * - Strict 2-device limit: each session locks to Host + first Receiver (3rd device rejected).
 * - Retained `host_ready` message lets the Receiver join immediately and is cleared on close.
 */

import { connectMqttWs } from './mqttWs.js';
import { createSyncPayload } from './sync.js';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_PAIRED_DEVICES = 2;
export const SYNC_PROTOCOL_VERSION = 'v5';

export const DEFAULT_MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const CHUNK_SIZE = 8000;
const LOOKUP_TIMEOUT_MS = 30000;
const PING_INTERVAL_MS = 2000;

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

export function buildPairUrl(otp, token, brokerIndex = 0) {
  const cleanOtp = normalizeOtp(otp);
  const query = `#pair=${cleanOtp}${token ? `&k=${encodeURIComponent(token)}` : ''}&b=${brokerIndex}`;
  if (typeof window === 'undefined') return query;
  return `${window.location.origin}${window.location.pathname}${query}`;
}

export function parsePairHash(hashStr = '') {
  if (!hashStr || !hashStr.startsWith('#pair=')) return null;
  const raw = hashStr.slice('#pair='.length);
  const [otpPart, ...rest] = raw.split('&');
  const otp = normalizeOtp(decodeURIComponent(otpPart || ''));
  if (otp.length !== 6) return null;

  let token = '';
  let brokerIndex = null;
  for (const part of rest) {
    if (part.startsWith('k=')) {
      token = decodeURIComponent(part.slice(2));
    } else if (part.startsWith('b=')) {
      const idx = Number.parseInt(part.slice(2), 10);
      if (Number.isInteger(idx) && idx >= 0) brokerIndex = idx;
    }
  }
  return { otp, token, brokerIndex };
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
  const encoded = new TextEncoder().encode(`cadence-e2e-v4:${clean}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `cadence/sync/${hex.slice(0, 24)}`;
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

async function connectFirstAvailableBroker(brokers, opts) {
  let lastErr = null;
  for (let i = 0; i < brokers.length; i++) {
    try {
      const client = await connectMqttWs(brokers[i], {
        ...opts,
        clientId: `cad_${generateRandomHex(7)}`,
      });
      return { client, brokerIndex: i };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('No sync broker reachable');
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
  brokers = DEFAULT_MQTT_BROKERS,
  wsHeaders,
}) {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    onError?.('Secure browser encryption (HTTPS) is required for live OTP/QR sync.');
    return { destroy: () => {} };
  }

  const otp = generateOtpCode();
  const token = generatePairToken();
  const sessionId = generateRandomHex(6);
  const baseTopic = await deriveTopicForOtp(otp);
  const readyTopic = `${baseTopic}/ready`;
  const msgTopic = `${baseTopic}/msg`;
  const expiresAt = Date.now() + OTP_TTL_MS;
  const hostKeys = await generateEcdhKeyPair();
  const hostPubB64 = await exportPublicKeyB64(hostKeys.publicKey);

  let closed = false;
  let pairedDeviceId = null;
  let transferStarted = false;
  let client = null;
  let expiryTimer = null;
  let announceTimer = null;

  const publishJson = (topic, obj, opts) => {
    try {
      client?.publish(topic, JSON.stringify(obj), opts);
    } catch {
      // Ignore if already closed
    }
  };

  const clearRetainedReady = () => {
    try {
      client?.publish(readyTopic, '', { retain: true });
    } catch {
      // Ignore
    }
  };

  const destroy = ({ announceClose = true } = {}) => {
    if (closed) return;
    closed = true;
    if (expiryTimer) clearTimeout(expiryTimer);
    if (announceTimer) clearInterval(announceTimer);
    if (announceClose) {
      clearRetainedReady();
      publishJson(msgTopic, { type: 'closed', sessionId });
    }
    try {
      client?.close();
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
        client.publish(
          msgTopic,
          JSON.stringify({
            type: 'chunk',
            sessionId,
            targetDeviceId: receiverDeviceId,
            transferId,
            idx: i,
            total: chunks.length,
            iv: i === 0 ? iv : undefined,
            encoding: i === 0 ? encoding : undefined,
            data: chunks[i],
          })
        );
        if (i < chunks.length - 1) await sleep(50);
      }
    } catch {
      transferStarted = false;
      onError?.('Failed to encrypt or send snapshot. Please try again.');
    }
  };

  try {
    const conn = await connectFirstAvailableBroker(brokers, {
      wsHeaders,
      connectTimeoutMs: 5000,
      onMessage: ({ topic, payload }) => {
        if (closed || topic !== msgTopic || !payload) return;
        let msg;
        try {
          msg = JSON.parse(payload);
        } catch {
          return;
        }
        if (!msg) return;

        // Respond immediately to live receiver pings (doesn't rely on broker RETAIN support!)
        if (msg.type === 'ping_host' && msg.deviceId) {
          publishJson(msgTopic, {
            type: 'host_ready',
            sessionId,
            targetDeviceId: msg.deviceId,
            pubKey: hostPubB64,
            createdAt: Date.now(),
            expiresAt,
          });
          return;
        }

        if (msg.sessionId !== sessionId) return;

        if (msg.type === 'join' && msg.deviceId && msg.pubKey) {
          // Strict 2-device limit (Host + first Receiver)
          if (pairedDeviceId && pairedDeviceId !== msg.deviceId) {
            publishJson(msgTopic, {
              type: 'full',
              sessionId,
              targetDeviceId: msg.deviceId,
              reason: 'Session full: maximum 2 devices can pair at a time.',
            });
            return;
          }
          if (pairedDeviceId === msg.deviceId) return;
          pairedDeviceId = msg.deviceId;

          if (msg.token && msg.token === token) {
            sendEncryptedSnapshot(msg.deviceId, msg.pubKey);
          } else {
            publishJson(msgTopic, {
              type: 'awaiting_approval',
              sessionId,
              targetDeviceId: msg.deviceId,
            });
            onPeerWaitingApproval?.({
              connectedDevices: 2,
              maxDevices: MAX_PAIRED_DEVICES,
              approveSend: () => sendEncryptedSnapshot(msg.deviceId, msg.pubKey),
              reject: () => {
                publishJson(msgTopic, {
                  type: 'rejected',
                  sessionId,
                  targetDeviceId: msg.deviceId,
                  reason: 'Transfer declined on the other device.',
                });
                pairedDeviceId = null;
                transferStarted = false;
              },
            });
          }
        } else if (msg.type === 'ack' && msg.deviceId === pairedDeviceId) {
          onComplete?.();
          setTimeout(() => destroy({ announceClose: true }), 200);
        }
      },
      onClose: () => {
        if (!closed) {
          onError?.('Sync connection dropped. Tap Regenerate OTP & QR to retry.');
          destroy({ announceClose: false });
        }
      },
    });

    if (closed) {
      conn.client.close();
      return { destroy: () => {} };
    }

    client = conn.client;
    const pairUrl = buildPairUrl(otp, token, conn.brokerIndex);

    const announceHostReady = () => {
      publishJson(
        readyTopic,
        {
          type: 'host_ready',
          sessionId,
          pubKey: hostPubB64,
          createdAt: Date.now(),
          expiresAt,
        },
        { retain: true }
      );
    };

    client.subscribe(msgTopic);
    await sleep(150);
    if (closed) {
      client.close();
      return { destroy: () => {} };
    }
    announceHostReady();
    // Periodically refresh retained host_ready in case a public broker cluster drops retained state
    announceTimer = setInterval(() => {
      if (!closed && !pairedDeviceId) announceHostReady();
    }, 8000);

    onReady?.({
      otp,
      token,
      pairUrl,
      expiresAt,
      brokerIndex: conn.brokerIndex,
      connectedDevices: 1,
      maxDevices: MAX_PAIRED_DEVICES,
    });

    return { otp, token, pairUrl, expiresAt, destroy: () => destroy({ announceClose: true }) };
  } catch {
    if (!closed) {
      onError?.('Could not reach sync relay (check internet or use File Backup).');
      destroy({ announceClose: false });
    }
    return { destroy: () => {} };
  }
}

/**
 * Starts a Receiver pairing session (connects via 6-digit OTP or scanned QR token).
 */
export async function startReceiverPairingSession({
  otp,
  token = '',
  brokerIndex = null,
  onStatus,
  onPayload,
  onError,
  brokers = DEFAULT_MQTT_BROKERS,
  wsHeaders,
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

  const baseTopic = await deriveTopicForOtp(cleanOtp);
  const readyTopic = `${baseTopic}/ready`;
  const msgTopic = `${baseTopic}/msg`;
  const deviceId = generateRandomHex(6);
  const receiverKeys = await generateEcdhKeyPair();
  const receiverPubB64 = await exportPublicKeyB64(receiverKeys.publicKey);

  // If QR URL specifies exact broker index, try that one first; otherwise check all brokers
  const orderedBrokers =
    brokerIndex !== null && brokers[brokerIndex]
      ? [brokers[brokerIndex], ...brokers.filter((_, i) => i !== brokerIndex)]
      : brokers;

  let closed = false;
  let joined = false;
  let received = false;
  let activeSessionId = null;
  let aesKey = null;
  let activeClient = null;
  const clients = [];
  const transfers = new Map();
  let lookupTimer = null;
  let pingTimer = null;
  let pingAttempt = 0;

  const destroy = () => {
    if (closed) return;
    closed = true;
    if (lookupTimer) clearTimeout(lookupTimer);
    if (pingTimer) clearInterval(pingTimer);
    for (const c of clients) {
      try {
        c.close();
      } catch {
        // Ignore
      }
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

  const handleChunk = async (clientRef, msg) => {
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
          try {
            clientRef.publish(
              msgTopic,
              JSON.stringify({ type: 'ack', sessionId: activeSessionId, deviceId })
            );
          } catch {
            // Ignore
          }
          setTimeout(destroy, 200);
        });
      } catch {
        onError?.('Failed to decrypt synced data. Please regenerate a new OTP and retry.');
        destroy();
      }
    }
  };

  onStatus?.('Looking up OTP session…');

  let anyConnected = false;
  for (const brokerUrl of orderedBrokers) {
    if (closed || joined) break;
    try {
      const client = await connectMqttWs(brokerUrl, {
        clientId: `cad_${generateRandomHex(7)}`,
        connectTimeoutMs: 5000,
        wsHeaders,
        onMessage: async ({ topic, payload }) => {
          if (closed || !payload) return;
          let msg;
          try {
            msg = JSON.parse(payload);
          } catch {
            return;
          }

          // Accept host_ready either from retained readyTopic OR direct live reply on msgTopic
          const isHostReadyMsg =
            msg?.type === 'host_ready' &&
            msg.sessionId &&
            msg.pubKey &&
            (topic === readyTopic ||
              (topic === msgTopic && (!msg.targetDeviceId || msg.targetDeviceId === deviceId)));

          if (isHostReadyMsg) {
            if (joined || msg.expiresAt <= Date.now()) return;
            joined = true;
            activeSessionId = msg.sessionId;
            activeClient = client;
            if (lookupTimer) clearTimeout(lookupTimer);
            if (pingTimer) clearInterval(pingTimer);

            try {
              const hostPub = await importPublicKeyB64(msg.pubKey);
              aesKey = await deriveSharedAesKey(receiverKeys.privateKey, hostPub);
              onStatus?.(
                token
                  ? 'Paired (2/2 devices)! Decrypting incoming snapshot…'
                  : 'Connected (2/2 devices)! Confirming with the other device…'
              );
              client.publish(
                msgTopic,
                JSON.stringify({
                  type: 'join',
                  sessionId: activeSessionId,
                  deviceId,
                  pubKey: receiverPubB64,
                  token: token || null,
                })
              );
            } catch {
              onError?.('Could not complete encrypted pairing. Please retry.');
              destroy();
            }
            return;
          }

          if (topic !== msgTopic || !activeSessionId || client !== activeClient) return;
          if (!msg || msg.sessionId !== activeSessionId) return;

          if (msg.type === 'closed' && !received) {
            onError?.('That OTP session expired or was closed on the other device.');
            destroy();
          } else if (msg.type === 'awaiting_approval' && msg.targetDeviceId === deviceId) {
            onStatus?.('Connected (2/2 devices)! Tap "Send Data Now" on the other device…');
          } else if (msg.type === 'full' && msg.targetDeviceId === deviceId) {
            onError?.(msg.reason || 'Pairing session is full (maximum 2 devices at a time).');
            destroy();
          } else if (msg.type === 'rejected' && msg.targetDeviceId === deviceId) {
            onError?.(msg.reason || 'Transfer declined on the other device.');
            destroy();
          } else if (msg.type === 'chunk') {
            handleChunk(client, msg);
          }
        },
      });

      if (closed || joined) {
        client.close();
        break;
      }

      anyConnected = true;
      clients.push(client);
      // Subscribe to BOTH msgTopic (for live ping_host replies) and readyTopic (for retained state)
      client.subscribe(msgTopic);
      client.subscribe(readyTopic);
      await sleep(180);
      if (closed || joined) break;

      const sendPing = () => {
        if (closed || joined) return;
        pingAttempt += 1;
        try {
          client.publish(msgTopic, JSON.stringify({ type: 'ping_host', deviceId }));
        } catch {
          // Ignore
        }
        if (pingAttempt > 1) {
          onStatus?.(`Searching for OTP ${formatOtpDisplay(cleanOtp)} (ping ${pingAttempt})…`);
        }
      };

      sendPing();
      pingTimer = setInterval(sendPing, PING_INTERVAL_MS);

      // Give this broker up to 4.5s to answer before trying fallback broker
      await sleep(4500);
      if (joined) break;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
    } catch {
      // Try next broker
    }
  }

  if (!closed && !anyConnected) {
    onError?.('Could not reach sync relay (check internet or use File Backup).');
    destroy();
  }

  return { destroy };
}
