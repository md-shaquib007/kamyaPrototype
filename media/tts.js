"use strict";

const WebSocket = require("ws");
const { Agent: UndiciAgent, request: undiciRequest } = require("undici");
const { cleanSpokenText, resamplePcm16Le, PLIVO_SAMPLE_RATE } = require("./audio");

const KAMYA_SARVAM_TTS_URL = "wss://api.sarvam.ai/text-to-speech/ws";
const KAMYA_SARVAM_TTS_MODEL = "bulbul:v3";
const KAMYA_SARVAM_TTS_VOICE = process.env.KAMYA_SARVAM_TTS_VOICE || "priya";
const KAMYA_SARVAM_TTS_LANGUAGE = "hi-IN";
const KAMYA_SARVAM_TTS_SAMPLE_RATE = 24000;

const KAMYA_ELEVENLABS_TTS_URL = "https://api.elevenlabs.io/v1/text-to-speech";
const KAMYA_ELEVENLABS_TTS_MODEL = process.env.KAMYA_ELEVENLABS_TTS_MODEL || "eleven_v3";
const KAMYA_ELEVENLABS_TTS_VOICE = process.env.KAMYA_ELEVENLABS_TTS_VOICE || "EXAVITQu4vr4xnSDxMaL";
const KAMYA_ELEVENLABS_TTS_SAMPLE_RATE = 24000;

const elevenLabsDispatcher = new UndiciAgent({
  connections: 4,
  keepAliveTimeout: 30_000,
  keepAliveMaxTimeout: 30_000,
});

/**
 * Creates Sarvam TTS configuration object.
 */
function createSarvamTtsConfig() {
  return {
    type: "config",
    data: {
      model: KAMYA_SARVAM_TTS_MODEL,
      target_language_code: KAMYA_SARVAM_TTS_LANGUAGE,
      speaker: KAMYA_SARVAM_TTS_VOICE,
      pace: 1.12,
      temperature: 1,
      speech_sample_rate: String(KAMYA_SARVAM_TTS_SAMPLE_RATE),
      output_audio_codec: "linear16",
      enable_preprocessing: true,
      min_buffer_size: 30,
      max_chunk_length: 200,
    },
  };
}

/**
 * Streams TTS from ElevenLabs HTTP chunked API.
 */
async function streamElevenLabsTts(text, handlers = {}) {
  const apiKey = String(process.env.ELEVENLABS_API_KEY || "").trim();
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not configured.");

  const voiceId = encodeURIComponent(KAMYA_ELEVENLABS_TTS_VOICE);
  const url = `${KAMYA_ELEVENLABS_TTS_URL}/${voiceId}/stream?output_format=pcm_${KAMYA_ELEVENLABS_TTS_SAMPLE_RATE}`;
  
  const response = await undiciRequest(url, {
    method: "POST",
    dispatcher: elevenLabsDispatcher,
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/pcm",
    },
    body: JSON.stringify({
      text: cleanSpokenText(text),
      model_id: KAMYA_ELEVENLABS_TTS_MODEL,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.85,
        style: 0,
        use_speaker_boost: true,
        speed: 1.05,
      },
    }),
  });

  if (response.statusCode >= 400) {
    const errorText = await response.body.text();
    throw new Error(`ElevenLabs TTS failed (${response.statusCode}): ${errorText}`);
  }

  handlers.onStart?.({
    provider: "elevenlabs",
    model: KAMYA_ELEVENLABS_TTS_MODEL,
    sampleRate: KAMYA_ELEVENLABS_TTS_SAMPLE_RATE,
  });

  let remainder = Buffer.alloc(0);
  for await (const rawChunk of response.body) {
    if (handlers.signal?.aborted) throw new Error("ElevenLabs TTS interrupted.");
    const combined = Buffer.concat([remainder, rawChunk]);
    const alignedLength = Math.floor(combined.length / 2) * 2;
    remainder = combined.subarray(alignedLength);
    const audioChunk = combined.subarray(0, alignedLength);
    if (audioChunk.length) {
      const pcm16 = resamplePcm16Le(audioChunk, KAMYA_ELEVENLABS_TTS_SAMPLE_RATE, PLIVO_SAMPLE_RATE);
      handlers.onChunk?.(pcm16, { provider: "elevenlabs", sampleRate: PLIVO_SAMPLE_RATE });
    }
  }
}

module.exports = {
  KAMYA_SARVAM_TTS_MODEL,
  KAMYA_SARVAM_TTS_VOICE,
  KAMYA_SARVAM_TTS_SAMPLE_RATE,
  createSarvamTtsConfig,
  streamElevenLabsTts,
};
