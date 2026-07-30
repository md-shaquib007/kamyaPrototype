"use strict";

const http = require("http");
const path = require("path");
const fs = require("fs");

// ── Core modules ──────────────────────────────────────────────────────────────
const {
  buildAnswerXml,
  createInboundCallSession,
  handleMediaUpgrade,
  updateInboundCallFromWebhook,
} = require("./telephony");

const ConfigManager   = require("./ai/config-manager");
const MemoryEngine    = require("./ai/memory");
const AnalyticsCollector = require("./analytics/collector");
const SessionManager  = require("./telephony/session-manager");

// ── Singleton instances ────────────────────────────────────────────────────────
const configManager  = new ConfigManager();
const memoryEngine   = new MemoryEngine();
const analytics      = new AnalyticsCollector();
const sessionMgr     = new SessionManager();

// ── Server constants ───────────────────────────────────────────────────────────
const port            = Number(process.env.PORT || process.env.KAMYA_PHONE_PORT || 8001);
const MAX_WEBHOOK_BYTES = 64 * 1024;
const ADMIN_TOKEN     = process.env.KAMYA_ADMIN_TOKEN || "kamya-admin-2024";

// ── Expose singletons for agent.js to import ──────────────────────────────────
module.exports = { configManager, memoryEngine, analytics, sessionMgr };

// ── Helpers ───────────────────────────────────────────────────────────────────
function readForm(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_WEBHOOK_BYTES) { reject(new Error("Webhook body is too large.")); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on("end", () => {
      const params = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
      resolve(Object.fromEntries(params));
    });
    request.on("error", reject);
  });
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_WEBHOOK_BYTES) { reject(new Error("Request body too large.")); request.destroy(); return; }
      chunks.push(chunk);
    });
    request.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch { resolve({}); }
    });
    request.on("error", reject);
  });
}

function sendXml(response, status, xml) {
  response.writeHead(status, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  response.end(xml);
}

function sendJson(response, status, data) {
  const body = JSON.stringify(data);
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization" });
  response.end(body);
}

function isAdminAuthorized(request) {
  const auth = request.headers["authorization"] || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  return token === ADMIN_TOKEN;
}

function handleAdminAuth(request, response) {
  if (!isAdminAuthorized(request)) {
    sendJson(response, 401, { error: "Unauthorized. Provide: Authorization: Bearer <token>" });
    return false;
  }
  return true;
}

// ── Serve static dashboard files ───────────────────────────────────────────────
function serveFile(response, filePath) {
  try {
    const ext = path.extname(filePath).toLowerCase();
    const mimeMap = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
    const mime = mimeMap[ext] || "text/plain";
    const content = fs.readFileSync(filePath);
    response.writeHead(200, { "Content-Type": mime + (ext !== ".png" && ext !== ".jpg" ? "; charset=utf-8" : ""), "Cache-Control": "no-store" });
    response.end(content);
  } catch {
    sendJson(response, 404, { error: "File not found" });
  }
}

// ── Simulated live session data for demo ──────────────────────────────────────
let activeDemoSession = null;

function getLiveSessions() {
  const sessions = [];
  for (const [id, session] of sessionMgr.sessions.entries()) {
    if (session.status === "connected") {
      sessions.push({
        id,
        from: session.from || "Unknown",
        to: session.to || "",
        direction: session.direction || "inbound",
        durationSec: Math.floor((Date.now() - session.createdAt) / 1000),
        stage: session.stage || "Greeting",
        metrics: session.metrics || {},
      });
    }
  }
  // Add demo session if no real calls
  if (sessions.length === 0 && activeDemoSession) {
    sessions.push(activeDemoSession);
  }
  return sessions;
}

// ── Main HTTP Server ───────────────────────────────────────────────────────────
const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const pathname = requestUrl.pathname.replace(/\/+$/, "") || "/";
  const method   = request.method.toUpperCase();

  // ── CORS preflight ────────────────────────────────────────────────────────
  if (method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    });
    response.end();
    return;
  }

  // ── Health check ──────────────────────────────────────────────────────────
  if (method === "GET" && pathname === "/healthz") {
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return;
  }

  // ── Serve dashboard HTML files ─────────────────────────────────────────────
  if (method === "GET" && pathname === "/admin") {
    serveFile(response, path.join(__dirname, "dashboard", "admin-dashboard.html"));
    return;
  }
  if (method === "GET" && pathname === "/operator") {
    serveFile(response, path.join(__dirname, "dashboard", "operator-dashboard.html"));
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ADMIN API — All routes under /api/kamya/admin/ require Bearer token auth
  // ═══════════════════════════════════════════════════════════════════════════

  // ── GET /api/kamya/admin/config ── Read current live config
  if (method === "GET" && pathname === "/api/kamya/admin/config") {
    if (!handleAdminAuth(request, response)) return;
    sendJson(response, 200, { success: true, config: configManager.getConfig() });
    return;
  }

  // ── PATCH /api/kamya/admin/config ── Live-update config without restart
  if (method === "PATCH" && pathname === "/api/kamya/admin/config") {
    if (!handleAdminAuth(request, response)) return;
    try {
      const updates = await readJson(request);
      const newConfig = configManager.updateConfig(updates);
      console.log("[kamya-admin] Config updated:", JSON.stringify(updates));
      sendJson(response, 200, { success: true, config: newConfig });
    } catch (err) {
      sendJson(response, 400, { error: err.message });
    }
    return;
  }

  // ── POST /api/kamya/admin/config/reset ── Reset config to defaults
  if (method === "POST" && pathname === "/api/kamya/admin/config/reset") {
    if (!handleAdminAuth(request, response)) return;
    const storageFile = path.join(__dirname, "storage", "admin_config.json");
    try { fs.unlinkSync(storageFile); } catch {}
    const fresh = new ConfigManager();
    Object.assign(configManager.config, fresh.config);
    sendJson(response, 200, { success: true, config: configManager.getConfig() });
    return;
  }

  // ── GET /api/kamya/admin/sessions ── List all active call sessions
  if (method === "GET" && pathname === "/api/kamya/admin/sessions") {
    if (!handleAdminAuth(request, response)) return;
    sendJson(response, 200, { success: true, sessions: getLiveSessions() });
    return;
  }

  // ── POST /api/kamya/admin/sessions/:id/interrupt ── Force barge-in
  if (method === "POST" && pathname.startsWith("/api/kamya/admin/sessions/") && pathname.endsWith("/interrupt")) {
    if (!handleAdminAuth(request, response)) return;
    const id = pathname.split("/")[5];
    const session = sessionMgr.getSession(id);
    if (!session) { sendJson(response, 404, { error: "Session not found" }); return; }
    // Signal would be sent via WS in a full integration
    console.log(`[kamya-admin] Force interrupt requested for session: ${id}`);
    sendJson(response, 200, { success: true, message: "Interrupt signal dispatched", sessionId: id });
    return;
  }

  // ── POST /api/kamya/admin/sessions/:id/hangup ── Hang up call
  if (method === "POST" && pathname.startsWith("/api/kamya/admin/sessions/") && pathname.endsWith("/hangup")) {
    if (!handleAdminAuth(request, response)) return;
    const id = pathname.split("/")[5];
    sessionMgr.endSession(id);
    console.log(`[kamya-admin] Hangup requested for session: ${id}`);
    sendJson(response, 200, { success: true, message: "Call ended", sessionId: id });
    return;
  }

  // ── GET /api/kamya/admin/analytics ── Telemetry summary
  if (method === "GET" && pathname === "/api/kamya/admin/analytics") {
    if (!handleAdminAuth(request, response)) return;
    const summary = analytics.getSummary();
    const recentTurns = analytics.metricsHistory.slice(-20).reverse();
    sendJson(response, 200, { success: true, summary, recentTurns });
    return;
  }

  // ── POST /api/kamya/admin/analytics/record ── Record a test turn (demo)
  if (method === "POST" && pathname === "/api/kamya/admin/analytics/record") {
    if (!handleAdminAuth(request, response)) return;
    try {
      const body = await readJson(request);
      const entry = analytics.recordTurn(body);
      sendJson(response, 201, { success: true, entry });
    } catch (err) {
      sendJson(response, 400, { error: err.message });
    }
    return;
  }

  // ── GET /api/kamya/admin/callers ── List all known callers from CRM
  if (method === "GET" && pathname === "/api/kamya/admin/callers") {
    if (!handleAdminAuth(request, response)) return;
    const callers = Object.fromEntries(memoryEngine.store.entries());
    sendJson(response, 200, { success: true, callers, total: memoryEngine.store.size });
    return;
  }

  // ── GET /api/kamya/admin/callers/:number ── Get a single caller profile
  if (method === "GET" && pathname.startsWith("/api/kamya/admin/callers/")) {
    if (!handleAdminAuth(request, response)) return;
    const number = decodeURIComponent(pathname.split("/")[5] || "");
    const caller = memoryEngine.getCallerMemory(number);
    sendJson(response, 200, { success: true, caller });
    return;
  }

  // ── PATCH /api/kamya/admin/callers/:number ── Update caller CRM record
  if (method === "PATCH" && pathname.startsWith("/api/kamya/admin/callers/")) {
    if (!handleAdminAuth(request, response)) return;
    try {
      const number = decodeURIComponent(pathname.split("/")[5] || "");
      const updates = await readJson(request);
      const caller = memoryEngine.updateCallerMemory(number, updates);
      sendJson(response, 200, { success: true, caller });
    } catch (err) {
      sendJson(response, 400, { error: err.message });
    }
    return;
  }

  // ── DELETE /api/kamya/admin/callers/:number ── Remove a caller record
  if (method === "DELETE" && pathname.startsWith("/api/kamya/admin/callers/")) {
    if (!handleAdminAuth(request, response)) return;
    const number = decodeURIComponent(pathname.split("/")[5] || "");
    const cleanNumber = String(number).replace(/[\s()-]/g, "");
    memoryEngine.store.delete(cleanNumber);
    memoryEngine._save();
    sendJson(response, 200, { success: true, message: `Deleted caller ${cleanNumber}` });
    return;
  }

  // ── POST /api/kamya/admin/sms ── Send follow-up SMS to a caller
  if (method === "POST" && pathname === "/api/kamya/admin/sms") {
    if (!handleAdminAuth(request, response)) return;
    try {
      const { phoneNumber, message } = await readJson(request);
      const result = await memoryEngine.sendFollowupSms(phoneNumber, message);
      sendJson(response, 200, { success: true, result });
    } catch (err) {
      sendJson(response, 400, { error: err.message });
    }
    return;
  }

  // ── GET /api/kamya/admin/status ── System health status
  if (method === "GET" && pathname === "/api/kamya/admin/status") {
    if (!handleAdminAuth(request, response)) return;
    sendJson(response, 200, {
      success: true,
      status: {
        server: "online",
        uptime: process.uptime(),
        memoryMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        activeSessions: getLiveSessions().length,
        totalCallers: memoryEngine.store.size,
        analyticsEntries: analytics.metricsHistory.length,
        config: configManager.getConfig(),
        timestamp: Date.now(),
      },
    });
    return;
  }

  // ── POST /api/kamya/admin/demo/start ── Start a demo call session
  if (method === "POST" && pathname === "/api/kamya/admin/demo/start") {
    if (!handleAdminAuth(request, response)) return;
    activeDemoSession = {
      id: "demo-" + Date.now(),
      from: "+919876543210",
      to: "+911234567890",
      direction: "inbound",
      durationSec: 0,
      stage: "Greeting",
      metrics: { sttLatencyMs: 118, llmLatencyMs: 274, ttsLatencyMs: 142 },
    };
    setInterval(() => { if (activeDemoSession) activeDemoSession.durationSec += 1; }, 1000).unref();
    // Seed some analytics demo data
    [
      { sttMs: 112, llmMs: 280, ttsMs: 138, interrupted: false, wordCount: 12 },
      { sttMs: 125, llmMs: 260, ttsMs: 150, interrupted: true,  wordCount: 8  },
      { sttMs: 108, llmMs: 295, ttsMs: 135, interrupted: false, wordCount: 18 },
      { sttMs: 130, llmMs: 270, ttsMs: 145, interrupted: false, wordCount: 10 },
    ].forEach((t) => analytics.recordTurn({ ...t, sessionId: activeDemoSession.id }));
    sendJson(response, 200, { success: true, session: activeDemoSession });
    return;
  }

  // ── POST /api/kamya/admin/demo/stop ── Stop demo session
  if (method === "POST" && pathname === "/api/kamya/admin/demo/stop") {
    if (!handleAdminAuth(request, response)) return;
    activeDemoSession = null;
    sendJson(response, 200, { success: true, message: "Demo session stopped." });
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TELEPHONY WEBHOOKS (Plivo / carrier callbacks — no auth required)
  // ═══════════════════════════════════════════════════════════════════════════

  if (method === "POST" && pathname === "/api/kamya/calls/inbound") {
    readForm(request)
      .then((fields) => {
        const session = createInboundCallSession(fields);
        sendXml(response, 200, buildAnswerXml(session.id));
      })
      .catch((error) => {
        sendXml(response, error.statusCode || 400, "<Response><Hangup/></Response>");
      });
    return;
  }

  if (method === "POST" && pathname === "/api/kamya/calls/inbound-event") {
    readForm(request)
      .then((fields) => {
        updateInboundCallFromWebhook(fields);
        response.writeHead(204, { "Cache-Control": "no-store" });
        response.end();
      })
      .catch(() => {
        response.writeHead(400, { "Cache-Control": "no-store" });
        response.end();
      });
    return;
  }

  // ── 404 ───────────────────────────────────────────────────────────────────
  sendJson(response, 404, { error: "Not found", path: pathname });
});

// ── WebSocket upgrade (media streaming) ───────────────────────────────────────
server.on("upgrade", (request, socket, head) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (requestUrl.pathname === "/api/kamya/calls/media") {
    handleMediaUpgrade(request, socket, head);
    return;
  }
  socket.write("HTTP/1.1 404 Not Found\r\n\r\n");
  socket.destroy();
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[kamya-phone] Gateway listening on http://127.0.0.1:${port}`);
  console.log(`[kamya-admin] Dashboard: http://127.0.0.1:${port}/admin`);
  console.log(`[kamya-admin] Token: ${ADMIN_TOKEN}`);
});
