"use strict";

/**
 * Android SIM Gateway Adapter — Bridge for Android App running on physical SIM phone.
 * 
 * Communicates with custom Android TelecomManager app streaming audio via WebSockets.
 */
class AndroidSimAdapter {
  constructor(options = {}) {
    this.name = "Android SIM Gateway";
  }

  isConfigured() {
    return Boolean(process.env.ANDROID_GATEWAY_TOKEN || process.env.KAMYA_ANDROID_SIM === "1");
  }

  parseInboundEvent(event = {}) {
    return {
      to: event.simNumber || "",
      from: event.callerNumber || "",
      callUuid: event.callId || "",
      direction: "inbound",
      simCarrier: event.carrier || "GSM",
    };
  }
}

module.exports = AndroidSimAdapter;
