import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const telephony = require("../telephony.js");

function withPlivoEnv(run) {
  const previous = {
    PLIVO_AUTH_ID: process.env.PLIVO_AUTH_ID,
    PLIVO_AUTH_TOKEN: process.env.PLIVO_AUTH_TOKEN,
    PLIVO_FROM_NUMBER: process.env.PLIVO_FROM_NUMBER,
    PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL,
  };
  Object.assign(process.env, {
    PLIVO_AUTH_ID: "MA_TEST",
    PLIVO_AUTH_TOKEN: "secret",
    PLIVO_FROM_NUMBER: "+14155550123",
    PUBLIC_BASE_URL: "https://voice.example.com",
  });
  return Promise.resolve(run()).finally(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("phone numbers require E.164 and accept common visual separators", () => {
  assert.equal(telephony.normalizeE164("+91 98765 43210"), "+919876543210");
  assert.equal(telephony.normalizeE164("+1 (415) 555-0123"), "+14155550123");
  assert.equal(telephony.normalizeE164("9876543210"), "");
  assert.equal(telephony.normalizeE164("+0123456789"), "");
});

test("outbound call uses protected Plivo callbacks and 16 kHz bidirectional audio", async () => {
  await withPlivoEnv(async () => {
    let request;
    const fakeFetch = async (url, options) => {
      request = { url, options };
      return new Response(JSON.stringify({ request_uuid: ["request-1"] }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    };
    const session = await telephony.createOutboundCall({
      to: "+919876543210",
      remoteAddress: "127.0.0.1",
      consentConfirmed: true,
    }, fakeFetch);

    assert.equal(session.status, "queued");
    assert.equal(session.to, "+919876543210");
    assert.match(request.url, /Account\/MA_TEST\/Call\/$/);
    assert.match(request.options.headers.Authorization, /^Basic /);

    const body = JSON.parse(request.options.body);
    assert.equal(body.from, "+14155550123");
    assert.equal(body.to, "+919876543210");
    assert.match(body.answer_url, /^https:\/\/voice\.example\.com\/api\/kamya\/calls\/answer\?token=/);
    assert.match(body.ring_url, /^https:\/\/voice\.example\.com\/api\/kamya\/calls\/event\?token=/);

    const xml = telephony.buildAnswerXml(session.id);
    assert.match(xml, /bidirectional="true"/);
    assert.match(xml, /keepCallAlive="true"/);
    assert.match(xml, /contentType="audio\/x-l16;rate=16000"/);
    assert.match(xml, /wss:\/\/voice\.example\.com\/api\/kamya\/calls\/media\?token=/);
  });
});

test("inbound Plivo calls create a protected bidirectional Kamya media session", async () => {
  await withPlivoEnv(async () => {
    const session = telephony.createInboundCallSession({
      To: "+14155550123",
      From: "+14155550199",
      Direction: "inbound",
      CallUUID: "inbound-call-1",
    });
    assert.equal(session.direction, "inbound");
    assert.equal(session.callUuid, "inbound-call-1");
    assert.equal(session.from, "+14155550199");
    const duplicate = telephony.createInboundCallSession({
      To: "+14155550123",
      From: "+14155550199",
      Direction: "inbound",
      CallUUID: "inbound-call-1",
    });
    assert.equal(duplicate.id, session.id);
    assert.match(telephony.buildAnswerXml(session.id), /wss:\/\/voice\.example\.com\/api\/kamya\/calls\/media\?token=/);
  });
});

test("inbound endpoint rejects calls for a different Plivo number", async () => {
  await withPlivoEnv(async () => {
    assert.throws(
      () => telephony.createInboundCallSession({
        To: "+14155550999",
        From: "+14155550199",
        Direction: "inbound",
      }),
      /unknown number/
    );
  });
});

test("local call runner creates or updates the inbound application and binds the owned number", async () => {
  await withPlivoEnv(async () => {
    const requests = [];
    const fakeFetch = async (url, options) => {
      requests.push({ url, options });
      if (url.includes("/Application/?")) {
        return new Response(JSON.stringify({ objects: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/Application/")) {
        return new Response(JSON.stringify({ app_id: "app-1" }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ message: "changed" }), {
        status: 202,
        headers: { "Content-Type": "application/json" },
      });
    };
    const result = await telephony.configureInboundApplication("https://fresh.example.com", fakeFetch);
    assert.equal(result.appId, "app-1");
    const createBody = JSON.parse(requests.find((request) => request.url.endsWith("/Application/")).options.body);
    assert.equal(createBody.answer_url, "https://fresh.example.com/api/kamya/calls/inbound/");
    assert.equal(createBody.log_incoming_messages, false);
    const numberRequest = requests.find((request) => request.url.includes("/Number/14155550123/"));
    assert.deepEqual(JSON.parse(numberRequest.options.body), { app_id: "app-1" });
  });
});

test("outbound calling requires contact permission confirmation", async () => {
  await assert.rejects(
    telephony.createOutboundCall({
      to: "+919876543210",
      remoteAddress: "127.0.0.1",
      consentConfirmed: false,
    }),
    /Confirm that this person/
  );
});

test("ending a queued call cancels its Plivo request UUID", async () => {
  await withPlivoEnv(async () => {
    const requests = [];
    const fakeFetch = async (url, options) => {
      requests.push({ url, options });
      if (options.method === "DELETE") return new Response(null, { status: 204 });
      return new Response(JSON.stringify({ request_uuid: "request-queued" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    };
    const session = await telephony.createOutboundCall({
      to: "+919876543211",
      remoteAddress: "::1",
      consentConfirmed: true,
    }, fakeFetch);
    await telephony.hangupOutboundCall(session.id, fakeFetch);
    assert.match(requests.at(-1).url, /\/Request\/request-queued\/$/);
    assert.equal(requests.at(-1).options.method, "DELETE");
  });
});

test("Sarvam 24 kHz PCM is converted to Plivo 16 kHz PCM", () => {
  const input = Buffer.alloc(480 * 2);
  for (let index = 0; index < 480; index += 1) {
    input.writeInt16LE(Math.round(Math.sin(index / 12) * 12000), index * 2);
  }
  const output = telephony.resamplePcm16Le(input, 24000, 16000);
  assert.equal(output.length, 320 * 2);
  assert.notEqual(output.readInt16LE(20), 0);
});
