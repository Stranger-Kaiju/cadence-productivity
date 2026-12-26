/**
 * Minimal, zero-dependency MQTT v3.1.1 client over WebSocket (QoS 0 + retained messages).
 * Works directly from browsers on HTTPS origins (including GitHub Pages) with no CORS
 * fetch restrictions and ~2 KB total code size.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function encodeRemainingLength(length) {
  const bytes = [];
  let x = length;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    bytes.push(digit);
  } while (x > 0);
  return bytes;
}

function encodeUtf8String(str) {
  const strBytes = textEncoder.encode(str);
  return [((strBytes.length >> 8) & 0xff), strBytes.length & 0xff, ...strBytes];
}

function concatBytes(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function buildConnectPacket(clientId) {
  const varHeader = new Uint8Array([
    0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, // "MQTT"
    0x04, // Protocol level 4 (MQTT 3.1.1)
    0x02, // Clean Session
    0x00, 0x3c, // Keep Alive: 60s
  ]);
  const payload = new Uint8Array(encodeUtf8String(clientId));
  const remLen = new Uint8Array(encodeRemainingLength(varHeader.length + payload.length));
  return concatBytes([new Uint8Array([0x10]), remLen, varHeader, payload]);
}

export function buildSubscribePacket(topic, packetId = 1) {
  const varHeader = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const payload = new Uint8Array([...encodeUtf8String(topic), 0x00]); // QoS 0
  const remLen = new Uint8Array(encodeRemainingLength(varHeader.length + payload.length));
  return concatBytes([new Uint8Array([0x82]), remLen, varHeader, payload]);
}

export function buildPublishPacket(topic, messageStr, { retain = false } = {}) {
  const headerByte = retain ? 0x31 : 0x30; // QoS 0
  const topicBytes = new Uint8Array(encodeUtf8String(topic));
  const msgBytes = messageStr ? textEncoder.encode(messageStr) : new Uint8Array(0);
  const remLen = new Uint8Array(encodeRemainingLength(topicBytes.length + msgBytes.length));
  return concatBytes([new Uint8Array([headerByte]), remLen, topicBytes, msgBytes]);
}

export function parseMqttPackets(buffer) {
  const packets = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const headerByte = buffer[offset];
    let multiplier = 1;
    let remLen = 0;
    let pos = offset + 1;
    let byte;
    let incomplete = false;

    do {
      if (pos >= buffer.length) {
        incomplete = true;
        break;
      }
      byte = buffer[pos++];
      remLen += (byte & 0x7f) * multiplier;
      multiplier *= 128;
    } while ((byte & 0x80) !== 0);

    if (incomplete || pos + remLen > buffer.length) break;

    const body = buffer.subarray(pos, pos + remLen);
    packets.push({ headerByte, type: (headerByte & 0xf0) >> 4, body });
    offset = pos + remLen;
  }

  return { packets, remaining: buffer.subarray(offset) };
}

export function decodePublishPacket(headerByte, body) {
  const qos = (headerByte & 0x06) >> 1;
  const retain = (headerByte & 0x01) === 1;
  if (body.length < 2) return null;
  const topicLen = (body[0] << 8) | body[1];
  let idx = 2 + topicLen;
  if (idx > body.length) return null;
  const topic = textDecoder.decode(body.subarray(2, idx));
  if (qos > 0) idx += 2; // Skip packet identifier
  const payload = textDecoder.decode(body.subarray(idx));
  return { topic, payload, retain };
}

/**
 * Connects to an MQTT v3.1.1 broker over WebSocket and resolves once CONNACK succeeds.
 */
export function connectMqttWs(
  brokerUrl,
  {
    clientId,
    connectTimeoutMs = 7000,
    onMessage,
    onClose,
    wsHeaders,
  } = {}
) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let connected = false;
    let closed = false;
    let rxBuffer = new Uint8Array(0);
    let pingTimer = null;
    let nextPacketId = 1;

    // Optional Node.js headers arg is only passed in test scripts; browsers ignore 3rd arg or use subprotocol only
    const ws = wsHeaders
      ? new WebSocket(brokerUrl, ['mqtt'], { headers: wsHeaders })
      : new WebSocket(brokerUrl, ['mqtt']);
    ws.binaryType = 'arraybuffer';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          ws.close();
        } catch {
          // Ignore
        }
        reject(new Error(`Timeout connecting to ${brokerUrl}`));
      }
    }, connectTimeoutMs);

    const cleanup = () => {
      clearTimeout(timer);
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = null;
    };

    const client = {
      brokerUrl,
      subscribe(topic) {
        if (closed || ws.readyState !== WebSocket.OPEN) return;
        ws.send(buildSubscribePacket(topic, nextPacketId++));
      },
      publish(topic, messageStr, opts) {
        if (closed || ws.readyState !== WebSocket.OPEN) {
          throw new Error('MQTT socket not open');
        }
        ws.send(buildPublishPacket(topic, messageStr, opts));
      },
      close() {
        if (closed) return;
        closed = true;
        cleanup();
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
          }
          ws.close();
        } catch {
          // Ignore
        }
      },
    };

    ws.addEventListener('open', () => {
      ws.send(buildConnectPacket(clientId));
    });

    ws.addEventListener('message', (event) => {
      const chunk = new Uint8Array(event.data);
      rxBuffer = concatBytes([rxBuffer, chunk]);
      const { packets, remaining } = parseMqttPackets(rxBuffer);
      rxBuffer = remaining;

      for (const pkt of packets) {
        if (pkt.type === 2) {
          // CONNACK
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            const returnCode = pkt.body[1];
            if (returnCode === 0) {
              connected = true;
              pingTimer = setInterval(() => {
                if (!closed && ws.readyState === WebSocket.OPEN) {
                  ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
                }
              }, 30000);
              resolve(client);
            } else {
              client.close();
              reject(new Error(`MQTT broker rejected connection (code ${returnCode})`));
            }
          }
        } else if (pkt.type === 3) {
          // PUBLISH
          const msg = decodePublishPacket(pkt.headerByte, pkt.body);
          if (msg) onMessage?.(msg);
        }
      }
    });

    ws.addEventListener('error', () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`Failed to connect to ${brokerUrl}`));
      }
    });

    ws.addEventListener('close', () => {
      cleanup();
      if (!settled) {
        settled = true;
        reject(new Error(`Connection closed by ${brokerUrl}`));
      } else if (connected && !closed) {
        closed = true;
        onClose?.();
      }
    });
  });
}
