"use strict";

const crypto = require("crypto");

const CALL_TTL_MS = 6 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_CALLS = 3;

/**
 * Session Manager — Tracks active call sessions, call directions, rate limits, and tokens.
 */
class SessionManager {
  constructor() {
    this.sessions = new Map();
    this.callAttempts = new Map();

    // Periodic cleanup of expired sessions
    setInterval(() => this.cleanup(), 60_000).unref();
  }

  createSession({ to, from, direction = "inbound", callUuid = "" }) {
    const token = crypto.randomBytes(24).toString("base64url");
    const session = {
      id: token,
      to,
      from,
      direction,
      status: "connected",
      createdAt: Date.now(),
      expiresAt: Date.now() + CALL_TTL_MS,
      requestUuid: "",
      callUuid,
      metrics: {
        startTime: Date.now(),
        sttLatencyMs: 0,
        llmLatencyMs: 0,
        ttsLatencyMs: 0,
        bargeInCount: 0,
      },
    };
    this.sessions.set(token, session);
    return session;
  }

  getSession(id) {
    const session = this.sessions.get(String(id || ""));
    if (!session || session.expiresAt < Date.now()) return null;
    return session;
  }

  updateSession(id, updates) {
    const session = this.getSession(id);
    if (!session) return null;
    Object.assign(session, updates);
    return session;
  }

  recordDtmf(id, digit) {
    const session = this.getSession(id);
    if (!session) return null;
    if (!session.dtmfDigits) session.dtmfDigits = "";
    session.dtmfDigits += String(digit || "").trim();
    return session;
  }

  endSession(id) {
    const session = this.getSession(id);
    if (session) {
      session.status = "ended";
      session.endedAt = Date.now();
    }
    return session;
  }

  enforceRateLimit(remoteAddress) {
    const key = String(remoteAddress || "unknown");
    const now = Date.now();
    const recent = (this.callAttempts.get(key) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX_CALLS) {
      const error = new Error("Call limit reached. Please try again in a few minutes.");
      error.statusCode = 429;
      throw error;
    }
    recent.push(now);
    this.callAttempts.set(key, recent);
  }

  cleanup() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (session.expiresAt < now) this.sessions.delete(id);
    }
  }
}

module.exports = SessionManager;
