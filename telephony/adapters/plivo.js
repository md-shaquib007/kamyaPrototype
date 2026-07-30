"use strict";

const { PLIVO_SAMPLE_RATE } = require("../../media/audio");

const INBOUND_APPLICATION_NAME = "Kamya_Inbound_Local";

function getPlivoConfig() {
  return {
    authId: String(process.env.PLIVO_AUTH_ID || "").trim(),
    authToken: String(process.env.PLIVO_AUTH_TOKEN || "").trim(),
    fromNumber: String(process.env.PLIVO_FROM_NUMBER || "").trim(),
    publicBaseUrl: String(process.env.PUBLIC_BASE_URL || "").trim().replace(/\/+$/, ""),
  };
}

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

class PlivoAdapter {
  constructor(options = {}) {
    this.name = "Plivo";
  }

  isConfigured() {
    const config = getPlivoConfig();
    return Boolean(
      config.authId && config.authToken && config.fromNumber && /^https:\/\//i.test(config.publicBaseUrl)
    );
  }

  buildAnswerXml(token, streamUrl, statusUrl) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-l16;rate=${PLIVO_SAMPLE_RATE}" noiseCancellation="true" statusCallbackUrl="${xmlEscape(statusUrl)}" statusCallbackMethod="POST">${xmlEscape(streamUrl)}</Stream>`,
      "</Response>",
    ].join("\n");
  }

  parseInboundWebhook(fields = {}) {
    return {
      to: fields.To || fields.to,
      from: fields.From || fields.from,
      callUuid: fields.CallUUID || fields.call_uuid,
      direction: String(fields.Direction || fields.direction || "inbound").toLowerCase(),
    };
  }
}

module.exports = PlivoAdapter;
