"use strict";

const net = require("net");
const { spawn } = require("child_process");
const { configureInboundApplication } = require("./telephony");

const port = Number(process.env.KAMYA_PHONE_PORT || 8001);
let tunnel = null;
let server = null;
let shuttingDown = false;

function isPortOpen() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.setTimeout(500, () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function stop(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  if (server && !server.killed) server.kill("SIGTERM");
  if (tunnel && !tunnel.killed) tunnel.kill("SIGTERM");
  setTimeout(() => process.exit(exitCode), 150).unref();
}

function startServer(publicBaseUrl) {
  console.log(`[kamya-calls] Secure callback ready: ${publicBaseUrl}`);
  server = spawn(
    process.execPath,
    ["--env-file=.env", "kamya/phone-server.js"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        PUBLIC_BASE_URL: publicBaseUrl,
        KAMYA_CALLS_PUBLIC: "0",
      },
      stdio: "inherit",
    }
  );
  server.once("exit", (code, signal) => {
    if (!shuttingDown) {
      console.error(`[kamya-calls] Server stopped (${signal || code || 0}).`);
      stop(Number(code || 1));
    }
  });
}

async function configureAndStart(publicBaseUrl) {
  process.env.PUBLIC_BASE_URL = publicBaseUrl;
  console.log(`[kamya-calls] Tunnel URL: ${publicBaseUrl}`);
  console.log("[kamya-calls] Connecting the purchased Plivo number to Kamya…");
  const configured = await configureInboundApplication(publicBaseUrl);
  console.log(`[kamya-calls] Inbound number ready: ${configured.number}`);
  startServer(publicBaseUrl);
}

async function main() {
  const required = ["PLIVO_AUTH_ID", "PLIVO_AUTH_TOKEN", "PLIVO_FROM_NUMBER"];
  const missing = required.filter((key) => !String(process.env[key] || "").trim());
  if (missing.length) {
    throw new Error(`Missing ${missing.join(", ")} in .env.`);
  }
  if (await isPortOpen()) {
    throw new Error(
      `Port ${port} is already in use. Stop the existing npm start process, then run npm run start:kamya-calls.`
    );
  }

  console.log("[kamya-calls] Creating a restricted temporary HTTPS tunnel…");
  tunnel = spawn(
    "ssh",
    [
      "-o", "StrictHostKeyChecking=no",
      "-o", "ExitOnForwardFailure=yes",
      "-o", "ServerAliveInterval=30",
      "-R", `80:127.0.0.1:${port}`,
      "nokey@localhost.run",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let discovered = false;
  const inspectTunnelOutput = (chunk) => {
    const text = String(chunk || "");
    const match = text.match(/https:\/\/[a-z0-9-]+\.lhr\.life/i);
    if (!discovered && match) {
      discovered = true;
      configureAndStart(match[0]).catch((error) => {
        console.error(`[kamya-calls] Could not configure inbound Plivo calling: ${error.message}`);
        stop(1);
      });
    }
    if (/error|failed|unable/i.test(text) && !match) process.stderr.write(text);
  };
  tunnel.stdout.on("data", inspectTunnelOutput);
  tunnel.stderr.on("data", inspectTunnelOutput);
  tunnel.once("error", (error) => {
    console.error(`[kamya-calls] Could not start the HTTPS tunnel: ${error.message}`);
    stop(1);
  });
  tunnel.once("exit", (code) => {
    if (!shuttingDown) {
      console.error(`[kamya-calls] Tunnel stopped (${code || 0}).`);
      stop(Number(code || 1));
    }
  });

  setTimeout(() => {
    if (!discovered && !shuttingDown) {
      console.error("[kamya-calls] The HTTPS tunnel did not become ready in time.");
      stop(1);
    }
  }, 25_000).unref();
}

process.once("SIGINT", () => stop(0));
process.once("SIGTERM", () => stop(0));
main().catch((error) => {
  console.error(`[kamya-calls] ${error.message}`);
  stop(1);
});
