"use strict";

const crypto = require("crypto");
const { WebSocketServer, WebSocket } = require("ws");
const { startKamyaSocketIo } = require("./agent");

const PLIVO_CONTENT_TYPE = "audio/x-l16";
const PLIVO_SAMPLE_RATE = 16000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_CALLS = 3;
const CALL_TTL_MS = 6 * 60 * 60 * 1000;
const INBOUND_APPLICATION_NAME = "Kamya_Inbound_Local";
const sessions = new Map();
const callAttempts = new Map();
const mediaServer = new WebSocketServer({ noServer: true });

function getPlivoConfig() {
  return {
    authId: String(process.env.PLIVO_AUTH_ID || "").trim(),
    authToken: String(process.env.PLIVO_AUTH_TOKEN || "").trim(),
    fromNumber: String(process.env.PLIVO_FROM_NUMBER || "").trim(),
    publicBaseUrl: String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, ""),
  };
}

function isPlivoConfigured() {
  const config = getPlivoConfig();
  return Boolean(
    config.authId
    && config.authToken
    && normalizeE164(config.fromNumber)
    && /^https:\/\//i.test(config.publicBaseUrl)
  );
}

function getTelephonyStatus() {
  return {
    configured: isPlivoConfigured(),
    provider: "plivo",
    localOnly: process.env.KAMYA_CALLS_PUBLIC !== "1",
  };
}

function normalizeE164(value) {
  const candidate = String(value || "").replace(/[\s()-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : "";
}

function isLoopbackAddress(value) {
  const address = String(value || "").replace(/^::ffff:/, "");
  return address === "127.0.0.1" || address === "::1";
}

function enforceDialAccess(remoteAddress) {
  if (process.env.KAMYA_CALLS_PUBLIC !== "1" && !isLoopbackAddress(remoteAddress)) {
    const error = new Error("Phone calling is available from this machine only.");
    error.statusCode = 403;
    throw error;
  }

  const key = String(remoteAddress || "unknown");
  const now = Date.now();
  const recent = (callAttempts.get(key) || []).filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_CALLS) {
    const error = new Error("Call limit reached. Try again in a few minutes.");
    error.statusCode = 429;
    throw error;
  }
  recent.push(now);
  callAttempts.set(key, recent);
}

function publicUrl(pathname, token) {
  const { publicBaseUrl } = getPlivoConfig();
  const url = new URL(pathname, `${publicBaseUrl}/`);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}

function websocketUrl(pathname, token) {
  const url = new URL(publicUrl(pathname, token));
  url.protocol = "wss:";
  return url.toString();
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildAnswerXml(token) {
  const session = sessions.get(String(token || ""));
  if (!session || session.expiresAt < Date.now()) return "";
  const streamUrl = websocketUrl("/api/kamya/calls/media", token);
  const statusUrl = publicUrl("/api/kamya/calls/stream-status", token);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-l16;rate=16000" noiseCancellation="true" statusCallbackUrl="${xmlEscape(statusUrl)}" statusCallbackMethod="POST">${xmlEscape(streamUrl)}</Stream>`,
    "</Response>",
  ].join("\n");
}

function createInboundCallSession(fields = {}) {
  if (!isPlivoConfigured()) {
    const error = new Error("Phone calling is not configured yet.");
    error.statusCode = 503;
    throw error;
  }

  const config = getPlivoConfig();
  const calledNumber = normalizeE164(fields.To || fields.to);
  const configuredNumber = normalizeE164(config.fromNumber);
  if (!calledNumber || calledNumber !== configuredNumber) {
    const error = new Error("The inbound call was addressed to an unknown number.");
    error.statusCode = 403;
    throw error;
  }

  const direction = String(fields.Direction || fields.direction || "inbound").toLowerCase();
  if (direction !== "inbound") {
    const error = new Error("Only inbound calls may use this endpoint.");
    error.statusCode = 403;
    throw error;
  }

  const callUuid = String(fields.CallUUID || fields.call_uuid || "").trim();
  if (callUuid) {
    for (const session of sessions.values()) {
      if (session.direction === "inbound" && session.callUuid === callUuid) return session;
    }
  }

  const token = crypto.randomBytes(24).toString("base64url");
  const session = {
    id: token,
    to: calledNumber,
    from: normalizeE164(fields.From || fields.from),
    direction: "inbound",
    status: "connected",
    createdAt: Date.now(),
    expiresAt: Date.now() + CALL_TTL_MS,
    requestUuid: "",
    callUuid,
  };
  sessions.set(token, session);
  return session;
}

async function plivoRequest(pathname, options = {}, fetchImpl = fetch) {
  const config = getPlivoConfig();
  const response = await fetchImpl(
    `https://api.plivo.com/v1/Account/${encodeURIComponent(config.authId)}${pathname}`,
    {
      ...options,
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.authId}:${config.authToken}`).toString("base64")}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    }
  );
  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }
  if (!response.ok) {
    const providerMessage = payload.message || payload.error;
    const readableMessage = typeof providerMessage === "string"
      ? providerMessage
      : providerMessage && typeof providerMessage === "object"
        ? JSON.stringify(providerMessage)
        : "Plivo rejected the call request.";
    const error = new Error(readableMessage);
    error.statusCode = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw error;
  }
  return payload;
}

async function createOutboundCall({ to, remoteAddress, consentConfirmed }, fetchImpl = fetch) {
  if (!consentConfirmed) {
    const error = new Error("Confirm that this person may be contacted before placing the call.");
    error.statusCode = 400;
    throw error;
  }
  const destination = normalizeE164(to);
  if (!destination) {
    const error = new Error("Enter a valid phone number with country code, for example +919876543210.");
    error.statusCode = 400;
    throw error;
  }
  if (!isPlivoConfigured()) {
    const error = new Error("Phone calling is not configured yet.");
    error.statusCode = 503;
    throw error;
  }
  enforceDialAccess(remoteAddress);

  const token = crypto.randomBytes(24).toString("base64url");
  const config = getPlivoConfig();
  const session = {
    id: token,
    to: destination,
    status: "queued",
    createdAt: Date.now(),
    expiresAt: Date.now() + CALL_TTL_MS,
    requestUuid: "",
    callUuid: "",
  };
  sessions.set(token, session);

  try {
    const payload = await plivoRequest("/Call/", {
      method: "POST",
      body: JSON.stringify({
        from: normalizeE164(config.fromNumber),
        to: destination,
        answer_url: publicUrl("/api/kamya/calls/answer", token),
        answer_method: "POST",
        ring_url: publicUrl("/api/kamya/calls/event", token),
        ring_method: "POST",
        hangup_url: publicUrl("/api/kamya/calls/event", token),
        hangup_method: "POST",
      }),
    }, fetchImpl);
    session.requestUuid = Array.isArray(payload.request_uuid)
      ? String(payload.request_uuid[0] || "")
      : String(payload.request_uuid || "");
    return { id: session.id, status: session.status, to: session.to };
  } catch (error) {
    sessions.delete(token);
    throw error;
  }
}

async function configureInboundApplication(publicBaseUrl, fetchImpl = fetch) {
  const baseUrl = String(publicBaseUrl || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\//i.test(baseUrl)) {
    throw new Error("A public HTTPS URL is required for inbound Plivo calls.");
  }
  process.env.PUBLIC_BASE_URL = baseUrl;

  const answerUrl = `${baseUrl}/api/kamya/calls/inbound/`;
  const hangupUrl = `${baseUrl}/api/kamya/calls/inbound-event/`;
  const list = await plivoRequest(
    `/Application/?app_name=${encodeURIComponent(INBOUND_APPLICATION_NAME)}&limit=20`,
    { method: "GET" },
    fetchImpl
  );
  const existing = (list.objects || []).find(
    (application) => application.app_name === INBOUND_APPLICATION_NAME
  );
  let appId = String(existing?.app_id || "");
  const applicationBody = {
    answer_url: answerUrl,
    answer_method: "POST",
    hangup_url: hangupUrl,
    hangup_method: "POST",
    log_incoming_messages: false,
  };

  if (appId) {
    await plivoRequest(`/Application/${encodeURIComponent(appId)}/`, {
      method: "POST",
      body: JSON.stringify(applicationBody),
    }, fetchImpl);
  } else {
    const created = await plivoRequest("/Application/", {
      method: "POST",
      body: JSON.stringify({
        app_name: INBOUND_APPLICATION_NAME,
        ...applicationBody,
      }),
    }, fetchImpl);
    appId = String(created.app_id || "");
  }
  if (!appId) throw new Error("Plivo did not return an application ID.");

  const number = normalizeE164(getPlivoConfig().fromNumber).slice(1);
  await plivoRequest(`/Number/${encodeURIComponent(number)}/`, {
    method: "POST",
    body: JSON.stringify({ app_id: appId }),
  }, fetchImpl);
  return { appId, answerUrl, number: `+${number}` };
}

async function hangupOutboundCall(id, fetchImpl = fetch) {
  const session = sessions.get(String(id || ""));
  if (!session) {
    const error = new Error("Call was not found.");
    error.statusCode = 404;
    throw error;
  }
  if (!session.callUuid && !session.requestUuid) {
    const error = new Error("The carrier has not assigned the call yet.");
    error.statusCode = 409;
    throw error;
  }
  const pathname = session.callUuid
    ? `/Call/${encodeURIComponent(session.callUuid)}/`
    : `/Request/${encodeURIComponent(session.requestUuid)}/`;
  await plivoRequest(pathname, { method: "DELETE" }, fetchImpl);
  session.status = "ended";
  return { id: session.id, status: session.status };
}

function updateCallFromWebhook(token, fields) {
  const session = sessions.get(String(token || ""));
  if (!session) return false;
  const event = [
    fields.Event,
    fields.event,
    fields.CallStatus,
    fields.status,
    fields.StatusReason,
  ].filter(Boolean).join(" ").toLowerCase();
  const callUuid = String(fields.CallUUID || fields.call_uuid || fields.callId || "");
  if (callUuid) session.callUuid = callUuid;
  if (event.includes("fail") || event.includes("reject") || event.includes("busy") || event.includes("no-answer")) {
    session.status = "failed";
  } else if (event.includes("ring")) session.status = "ringing";
  else if (event.includes("answer") || event.includes("start")) session.status = "connected";
  else if (event.includes("hangup") || event.includes("stop") || event.includes("complete")) session.status = "ended";
  return true;
}

function updateInboundCallFromWebhook(fields) {
  const callUuid = String(fields.CallUUID || fields.call_uuid || "").trim();
  if (!callUuid) return false;
  for (const session of sessions.values()) {
    if (session.direction === "inbound" && session.callUuid === callUuid) {
      return updateCallFromWebhook(session.id, fields);
    }
  }
  return false;
}

function createInProcessSocket(onOutput) {
  const handlers = new Map();
  return {
    on(event, handler) {
      const list = handlers.get(event) || [];
      list.push(handler);
      handlers.set(event, list);
    },
    emit(event, payload) {
      onOutput(event, payload);
    },
    receive(event, payload) {
      for (const handler of handlers.get(event) || []) handler(payload);
    },
  };
}

function resamplePcm16Le(buffer, inputRate, outputRate = PLIVO_SAMPLE_RATE) {
  const audio = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  const sourceLength = Math.floor(audio.length / 2);
  if (!sourceLength) return Buffer.alloc(0);
  if (Number(inputRate) === outputRate) return audio.subarray(0, sourceLength * 2);
  const targetLength = Math.max(1, Math.floor(sourceLength * outputRate / Number(inputRate || outputRate)));
  const output = Buffer.allocUnsafe(targetLength * 2);
  for (let index = 0; index < targetLength; index += 1) {
    const position = index * Number(inputRate) / outputRate;
    const left = Math.min(sourceLength - 1, Math.floor(position));
    const right = Math.min(sourceLength - 1, left + 1);
    const fraction = position - left;
    const sample = Math.round(
      audio.readInt16LE(left * 2) * (1 - fraction)
      + audio.readInt16LE(right * 2) * fraction
    );
    output.writeInt16LE(Math.max(-32768, Math.min(32767, sample)), index * 2);
  }
  return output;
}

function startMediaSession(ws, session) {
  let streamId = "";
  const transport = createInProcessSocket((event, payload = {}) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (event === "kamya.audio.delta") {
      const pcm = resamplePcm16Le(payload.audio, payload.sampleRate, PLIVO_SAMPLE_RATE);
      if (!pcm.length) return;
      ws.send(JSON.stringify({
        event: "playAudio",
        media: {
          contentType: PLIVO_CONTENT_TYPE,
          sampleRate: PLIVO_SAMPLE_RATE,
          payload: pcm.toString("base64"),
        },
      }));
    } else if (event === "kamya.interrupt" && streamId) {
      ws.send(JSON.stringify({ event: "clearAudio", streamId }));
    }
  });

  startKamyaSocketIo(transport);
  ws.on("message", (raw) => {
    let event;
    try {
      event = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (event.event === "start") {
      streamId = String(event.start?.streamId || "");
      session.callUuid = String(event.start?.callId || session.callUuid);
      session.status = "connected";
      transport.receive("kamya.start", { ttsProvider: "sarvam", callMode: "telephony" });
      return;
    }
    if (event.event === "media" && event.media?.payload) {
      transport.receive("kamya.audio", { audio: Buffer.from(event.media.payload, "base64") });
      return;
    }
    if (event.event === "stop") {
      session.status = "ended";
      transport.receive("kamya.stop");
    }
  });
  ws.on("close", () => {
    if (session.status === "connected") session.status = "ended";
    transport.receive("disconnect");
  });
  ws.on("error", () => transport.receive("disconnect"));
}

function handleMediaUpgrade(request, socket, head) {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);
  const token = requestUrl.searchParams.get("token") || "";
  const session = sessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }
  mediaServer.handleUpgrade(request, socket, head, (ws) => startMediaSession(ws, session));
}

function getCallSession(id) {
  const session = sessions.get(String(id || ""));
  if (!session) return null;
  return { id: session.id, status: session.status, to: session.to };
}

setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.expiresAt < now) sessions.delete(id);
  }
  for (const [key, attempts] of callAttempts) {
    const recent = attempts.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);
    if (recent.length) callAttempts.set(key, recent);
    else callAttempts.delete(key);
  }
}, 60_000).unref();

module.exports = {
  PLIVO_CONTENT_TYPE,
  PLIVO_SAMPLE_RATE,
  buildAnswerXml,
  configureInboundApplication,
  createInboundCallSession,
  createOutboundCall,
  getCallSession,
  getTelephonyStatus,
  handleMediaUpgrade,
  hangupOutboundCall,
  normalizeE164,
  resamplePcm16Le,
  updateCallFromWebhook,
  updateInboundCallFromWebhook,
};
