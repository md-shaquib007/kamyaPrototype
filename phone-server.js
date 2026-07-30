"use strict";

const http = require("http");
const {
  buildAnswerXml,
  createInboundCallSession,
  handleMediaUpgrade,
  updateInboundCallFromWebhook,
} = require("./telephony");

const port = Number(process.env.PORT || process.env.KAMYA_PHONE_PORT || 8001);
const MAX_WEBHOOK_BYTES = 64 * 1024;

function readForm(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_WEBHOOK_BYTES) {
        reject(new Error("Webhook body is too large."));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      const params = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
      resolve(Object.fromEntries(params));
    });
    request.on("error", reject);
  });
}

function sendXml(response, status, xml) {
  response.writeHead(status, {
    "Content-Type": "application/xml; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(xml);
}

const server = http.createServer((request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const pathname = requestUrl.pathname.replace(/\/+$/, "") || "/";

  if (request.method === "GET" && pathname === "/healthz") {
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return;
  }

  if (request.method === "POST" && pathname === "/api/kamya/calls/inbound") {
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

  if (request.method === "POST" && pathname === "/api/kamya/calls/inbound-event") {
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

  response.writeHead(404, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end("Not found");
});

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
});
