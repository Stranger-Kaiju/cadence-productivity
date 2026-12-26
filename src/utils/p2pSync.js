/**
 * Direct 2-device WebRTC pairing using a 6-digit OTP and/or scannable QR code.
 * Uses PeerJS signaling only to broker the connection; data transfers peer-to-peer
 * over a DTLS-encrypted DataChannel with a strict 2-device limit (host + 1 receiver).
 */

import { createSyncPayload } from './sync.js';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_PAIRED_DEVICES = 2;

export function generateOtpCode() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(buf[0] % 1000000).padStart(6, '0');
  }
  return String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
}

export function generatePairToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2, 10);
}

export function normalizeOtp(input = '') {
  return String(input).replace(/\D/g, '').slice(0, 6);
}

export function formatOtpDisplay(otp = '') {
  const digits = normalizeOtp(otp);
  if (digits.length !== 6) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function getPeerIdForOtp(otp) {
  return `cadence-pair-v2-${normalizeOtp(otp)}`;
}

export function buildPairUrl(otp, token) {
  const base = `${window.location.origin}${window.location.pathname}`;
  const cleanOtp = normalizeOtp(otp);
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

/**
 * Starts a Host session (shows OTP + QR code, accepts at most 1 peer = 2 devices total).
 */
export async function startHostPairingSession({
  stateSnapshot,
  onReady,
  onPeerWaitingApproval,
  onSending,
  onComplete,
  onError,
  onExpired,
}) {
  const { Peer } = await import('peerjs');
  const otp = generateOtpCode();
  const token = generatePairToken();
  const peerId = getPeerIdForOtp(otp);
  const pairUrl = buildPairUrl(otp, token);
  const expiresAt = Date.now() + OTP_TTL_MS;

  let closed = false;
  let activeConn = null;
  let expiryTimer = null;

  const peer = new Peer(peerId, { debug: 0 });

  const destroy = () => {
    if (closed) return;
    closed = true;
    if (expiryTimer) clearTimeout(expiryTimer);
    try {
      activeConn?.close();
    } catch {
      // Ignore close errors
    }
    try {
      peer.destroy();
    } catch {
      // Ignore destroy errors
    }
  };

  expiryTimer = setTimeout(() => {
    if (!closed) {
      onExpired?.();
      destroy();
    }
  }, OTP_TTL_MS);

  const sendPayload = (conn) => {
    onSending?.();
    const payload = createSyncPayload(stateSnapshot);
    try {
      conn.send({ type: 'payload', payload });
    } catch {
      onError?.('Failed to send data over peer connection.');
    }
  };

  peer.on('open', () => {
    if (closed) return;
    onReady?.({ otp, token, pairUrl, expiresAt, connectedDevices: 1, maxDevices: MAX_PAIRED_DEVICES });
  });

  peer.on('connection', (conn) => {
    // Enforce strict 2-device limit (host + 1 receiver)
    if (activeConn && activeConn !== conn) {
      conn.on('open', () => {
        try {
          conn.send({
            type: 'error',
            reason: 'Pairing session is full (maximum 2 devices at a time).',
          });
        } catch {
          // Ignore send errors
        }
        setTimeout(() => conn.close(), 150);
      });
      return;
    }

    activeConn = conn;

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'hello') {
        if (msg.token && msg.token === token) {
          // QR code verified automatically via secret token
          sendPayload(conn);
        } else {
          // Manual 6-digit OTP entry requires sender confirmation
          onPeerWaitingApproval?.({
            connectedDevices: 2,
            maxDevices: MAX_PAIRED_DEVICES,
            approveSend: () => sendPayload(conn),
            reject: () => {
              try {
                conn.send({ type: 'error', reason: 'Transfer declined on the other device.' });
              } catch {
                // Ignore
              }
              activeConn = null;
              setTimeout(() => conn.close(), 150);
            },
          });
        }
      } else if (msg.type === 'ack') {
        onComplete?.();
        setTimeout(destroy, 400);
      }
    });

    conn.on('close', () => {
      if (!closed) {
        activeConn = null;
      }
    });
  });

  peer.on('error', (err) => {
    if (closed) return;
    if (err?.type === 'unavailable-id') {
      onError?.('That code collided with an active session. Tap Regenerate Code.');
    } else {
      onError?.('Could not start live pairing (check internet connection or use File Backup).');
    }
    destroy();
  });

  return { otp, token, pairUrl, expiresAt, destroy };
}

/**
 * Starts a Receiver session (connects to a Host via 6-digit OTP or scanned QR token).
 */
export async function startReceiverPairingSession({
  otp,
  token = '',
  onStatus,
  onPayload,
  onError,
}) {
  const cleanOtp = normalizeOtp(otp);
  if (cleanOtp.length !== 6) {
    onError?.('Please enter a valid 6-digit OTP code.');
    return { destroy: () => {} };
  }

  const { Peer } = await import('peerjs');
  const peer = new Peer({ debug: 0 });
  let closed = false;
  let activeConn = null;
  let received = false;

  const connectTimeout = setTimeout(() => {
    if (!closed && !received) {
      onError?.('Timed out connecting. Make sure the OTP code is active and both devices are online (or use File Backup).');
      destroy();
    }
  }, 20000);

  const destroy = () => {
    if (closed) return;
    closed = true;
    clearTimeout(connectTimeout);
    try {
      activeConn?.close();
    } catch {
      // Ignore
    }
    try {
      peer.destroy();
    } catch {
      // Ignore
    }
  };

  peer.on('open', () => {
    if (closed) return;
    onStatus?.('Connecting to paired device…');
    const conn = peer.connect(getPeerIdForOtp(cleanOtp), { reliable: true });
    activeConn = conn;

    conn.on('open', () => {
      onStatus?.(
        token
          ? 'Paired (2/2 devices)! Receiving snapshot…'
          : 'Connected (2/2 devices)! Waiting for the other device to confirm Send…'
      );
      conn.send({ type: 'hello', token: token || null });
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'payload' && msg.payload?.data) {
        received = true;
        clearTimeout(connectTimeout);
        onPayload?.(msg.payload, () => {
          try {
            conn.send({ type: 'ack' });
          } catch {
            // Ignore
          }
          setTimeout(destroy, 300);
        });
      } else if (msg.type === 'error') {
        onError?.(msg.reason || 'Pairing rejected by the other device.');
        destroy();
      }
    });

    conn.on('close', () => {
      if (!closed && !received) {
        onError?.('Connection closed before data transfer completed.');
        destroy();
      }
    });
  });

  peer.on('error', (err) => {
    if (closed) return;
    if (err?.type === 'peer-unavailable') {
      onError?.('No active device found for that OTP. Check the 6-digit code and ensure it has not expired.');
    } else {
      onError?.('Live pairing failed. Check internet connectivity or use File Backup (.json).');
    }
    destroy();
  });

  return { destroy };
}
