"use strict";

const WebSocket = require("ws");

const KAMYA_FLUX_URL = "wss://api.deepgram.com/v2/listen";
const KAMYA_FLUX_MODEL = process.env.KAMYA_DEEPGRAM_MODEL || "flux-general-multi";
const KAMYA_SAMPLE_RATE = 16000;
const KAMYA_EOT_THRESHOLD = Number(process.env.KAMYA_EOT_THRESHOLD || 0.7);
const KAMYA_EAGER_EOT_THRESHOLD = Number(process.env.KAMYA_EAGER_EOT_THRESHOLD || 0.45);
const KAMYA_EOT_TIMEOUT_MS = Number(process.env.KAMYA_EOT_TIMEOUT_MS || 3000);

function createKamyaFluxUrl() {
  const url = new URL(KAMYA_FLUX_URL);
  url.searchParams.set("model", KAMYA_FLUX_MODEL);
  url.searchParams.set("encoding", "linear16");
  url.searchParams.set("sample_rate", String(KAMYA_SAMPLE_RATE));
  url.searchParams.set("eot_threshold", String(KAMYA_EOT_THRESHOLD));
  url.searchParams.set("eager_eot_threshold", String(KAMYA_EAGER_EOT_THRESHOLD));
  url.searchParams.set("eot_timeout_ms", String(KAMYA_EOT_TIMEOUT_MS));
  url.searchParams.append("language_hint", "en");
  url.searchParams.append("language_hint", "hi");
  return url.toString();
}

/**
 * Creates a Deepgram Flux STT connection for real-time streaming audio transcription.
 */
function createSttStream({ onTranscript, onError, onClose }) {
  const apiKey = String(process.env.DEEPGRAM_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("DEEPGRAM_API_KEY is not configured.");
  }

  const ws = new WebSocket(createKamyaFluxUrl(), {
    headers: { Authorization: `Token ${apiKey}` },
  });

  ws.on("open", () => {
    // Ready to receive PCM audio chunks
  });

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(String(raw));
      if (data.type === "Results" || data.channel?.alternatives?.[0]) {
        const transcript = data.channel?.alternatives?.[0]?.transcript || "";
        const isFinal = Boolean(data.is_final || data.speech_final);
        if (transcript.trim() && onTranscript) {
          onTranscript({ transcript: transcript.trim(), isFinal, raw: data });
        }
      }
    } catch (err) {
      if (onError) onError(err);
    }
  });

  ws.on("error", (err) => {
    if (onError) onError(err);
  });

  ws.on("close", () => {
    if (onClose) onClose();
  });

  return {
    sendAudio(pcmChunk) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(pcmChunk);
      }
    },
    close() {
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {}
    },
  };
}

module.exports = {
  createSttStream,
  createKamyaFluxUrl,
};
