"use strict";

/**
 * Asterisk Telephony Adapter — Template for USB GSM Dongle / SIM Card Gateways.
 * 
 * Supports Asterisk SIP/RTP audio streams connected via chan_dongle or GoIP GSM gateway.
 */
class AsteriskAdapter {
  constructor(options = {}) {
    this.name = "Asterisk GSM Dongle";
    this.host = options.host || "127.0.0.1";
    this.port = options.port || 5060;
  }

  isConfigured() {
    return Boolean(process.env.ASTERISK_SIP_SERVER || process.env.KAMYA_ASTERISK_ENABLED === "1");
  }

  formatSipUri(extension) {
    return `sip:${extension}@${this.host}:${this.port}`;
  }

  parseInboundWebhook(headers = {}) {
    return {
      to: headers["x-called-number"] || headers["to"] || "",
      from: headers["x-caller-number"] || headers["from"] || "",
      callUuid: headers["x-call-id"] || "",
      direction: "inbound",
    };
  }
}

module.exports = AsteriskAdapter;
